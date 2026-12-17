package com.financetracker.ai.domain.engine;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Single deterministic source of truth for all BigDecimal monetary calculations.
 * Excludes internal transfers and investments from expenses, supports split-aware
 * category aggregation, and computes same-period vs prior-period refund netting.
 */
@Component
public class FinanceEngine {
    private final JdbcTemplate jdbc;

    public FinanceEngine(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public BigDecimal sum(String sql, Object... args) {
        BigDecimal v = jdbc.queryForObject(sql, BigDecimal.class, args);
        return v == null
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : v.setScale(2, RoundingMode.HALF_UP);
    }

    public Map<String, BigDecimal> monthlySummary(String yearMonth) {
        PeriodRange range = PeriodRange.forYearMonth(yearMonth);
        return periodSummary(range, null);
    }

    public Map<String, BigDecimal> periodSummary(PeriodRange range, String personId) {
        Timestamp s = range.sqlStart();
        Timestamp e = range.sqlEndExclusive();
        String personClause = buildPersonFilter("t", personId);

        BigDecimal income = queryTotalForType("INCOME", s, e, personClause, personId);
        BigDecimal grossExpense = queryTotalForType("EXPENSE", s, e, personClause, personId);
        BigDecimal investments = queryTotalForType("INVESTMENT", s, e, personClause, personId);
        BigDecimal transfers = queryTotalForType("TRANSFER", s, e, personClause, personId);

        BigDecimal samePeriodRefunds = querySamePeriodRefunds(s, e, personClause, personId);
        BigDecimal totalRefunds = queryTotalForType("REFUND", s, e, personClause, personId);
        BigDecimal priorPeriodRefunds = totalRefunds.subtract(samePeriodRefunds)
                .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

        BigDecimal netExpense = grossExpense.subtract(samePeriodRefunds)
                .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal savings = income.subtract(netExpense).setScale(2, RoundingMode.HALF_UP);
        BigDecimal rate = income.compareTo(BigDecimal.ZERO) == 0
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : savings.multiply(BigDecimal.valueOf(100))
                        .divide(income, 2, RoundingMode.HALF_UP);

        return Map.of(
                "income", income,
                "expense", netExpense,
                "grossExpense", grossExpense,
                "samePeriodRefunds", samePeriodRefunds,
                "priorPeriodRefunds", priorPeriodRefunds,
                "investments", investments,
                "transfers", transfers,
                "savings", savings,
                "savingsRate", rate
        );
    }

    public List<Map<String, Object>> categoryBreakdown(String yearMonth) {
        return categoryBreakdown(PeriodRange.forYearMonth(yearMonth), null);
    }

    /**
     * Split-aware category spend strictly for CONFIRMED EXPENSE transactions.
     * Ensures SUM(categoryBreakdown) equals grossExpense without double-counting splits.
     */
    public List<Map<String, Object>> categoryBreakdown(PeriodRange range, String personId) {
        List<Object> args = new ArrayList<>();
        args.add(range.sqlStart());
        args.add(range.sqlEndExclusive());
        String personClause = buildPersonFilter("t", personId);
        if (!personClause.isEmpty() && !"SHARED".equalsIgnoreCase(personId)) {
            args.add(personId);
        }
        args.add(com.financetracker.ai.config.CurrentUser.requireUserId());

        String sql = """
            SELECT COALESCE(eff_cat, 'UNCATEGORIZED') AS category_id,
                   COALESCE(c.name, COALESCE(eff_cat, 'Uncategorized')) AS category_name,
                   COALESCE(SUM(eff_amt), 0) AS total
            FROM (
                SELECT COALESCE(s.category_id, t.category_id) AS eff_cat,
                       COALESCE(s.amount, t.amount) AS eff_amt
                FROM transactions t
                LEFT JOIN transaction_splits s ON t.is_split = TRUE AND s.transaction_id = t.id
                WHERE t.status = 'CONFIRMED'
                  AND t.type = 'EXPENSE'
                  AND t.tx_date >= ? AND t.tx_date < ?
            """ + personClause + " AND t.owner_user_id = ?" + """
            ) agg
            LEFT JOIN categories c ON c.id = agg.eff_cat
            GROUP BY COALESCE(eff_cat, 'UNCATEGORIZED'), COALESCE(c.name, COALESCE(eff_cat, 'Uncategorized'))
            ORDER BY total DESC
            """;
        return jdbc.queryForList(sql, args.toArray());
    }

    public List<Map<String, Object>> monthlyTrend(int months, String personId) {
        int count = Math.max(1, Math.min(months, 24));
        java.time.YearMonth current = java.time.YearMonth.now();
        List<Map<String, Object>> trend = new ArrayList<>();
        for (int i = count - 1; i >= 0; i--) {
            java.time.YearMonth ym = current.minusMonths(i);
            PeriodRange range = PeriodRange.forYearMonth(ym.toString());
            Map<String, BigDecimal> s = periodSummary(range, personId);
            trend.add(Map.of(
                    "yearMonth", ym.toString(),
                    "income", s.get("income"),
                    "expense", s.get("expense"),
                    "savings", s.get("savings")
            ));
        }
        return trend;
    }

    private BigDecimal queryTotalForType(
            String type, Timestamp start, Timestamp end, String personClause, String personId) {
        List<Object> args = new ArrayList<>();
        args.add(type);
        args.add(start);
        args.add(end);
        if (!personClause.isEmpty() && !"SHARED".equalsIgnoreCase(personId)) {
            args.add(personId);
        }
        args.add(com.financetracker.ai.config.CurrentUser.requireUserId());
        String sql = "SELECT COALESCE(SUM(t.amount), 0) FROM transactions t "
                + "WHERE t.status = 'CONFIRMED' AND t.type = ? AND t.tx_date >= ? AND t.tx_date < ?"
                + personClause + " AND t.owner_user_id = ?";
        return sum(sql, args.toArray());
    }

    private BigDecimal querySamePeriodRefunds(
            Timestamp start, Timestamp end, String personClause, String personId) {
        List<Object> args = new ArrayList<>();
        args.add(start);
        args.add(end);
        args.add(start);
        args.add(end);
        if (!personClause.isEmpty() && !"SHARED".equalsIgnoreCase(personId)) {
            args.add(personId);
        }
        args.add(com.financetracker.ai.config.CurrentUser.requireUserId());
        String sql = """
            SELECT COALESCE(SUM(t.amount), 0)
            FROM transactions t
            JOIN transactions orig ON t.linked_transaction_id = orig.id
            WHERE t.status = 'CONFIRMED'
              AND t.type = 'REFUND'
              AND t.tx_date >= ? AND t.tx_date < ?
              AND orig.status = 'CONFIRMED'
              AND orig.type = 'EXPENSE'
              AND orig.tx_date >= ? AND orig.tx_date < ?
              AND orig.owner_user_id = t.owner_user_id
            """ + personClause + " AND t.owner_user_id = ?";
        return sum(sql, args.toArray());
    }

    private static String buildPersonFilter(String alias, String personId) {
        if (personId == null || personId.isBlank() || "ALL".equalsIgnoreCase(personId)) {
            return "";
        }
        if ("SHARED".equalsIgnoreCase(personId)) {
            return " AND " + alias + ".person_id IS NULL";
        }
        return " AND " + alias + ".person_id = ?";
    }
}
