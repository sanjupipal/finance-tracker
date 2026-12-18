package com.financetracker.ai.service;

import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.domain.engine.SqlFilterHelper;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Generates deterministic, person-scoped, evidence-backed financial insights where every
 * insight carries supporting transaction IDs, BigDecimal math, and an actionable route.
 */
@Service
public class InsightsService {

    private final FinanceEngine engine;
    private final BudgetService budgetService;
    private final BillService billService;
    private final JdbcTemplate jdbc;

    public InsightsService(FinanceEngine engine, BudgetService budgetService,
                           BillService billService, JdbcTemplate jdbc) {
        this.engine = engine;
        this.budgetService = budgetService;
        this.billService = billService;
        this.jdbc = jdbc;
    }

    public record FinancialInsight(
            String id,
            String kind,
            String severity,
            String title,
            String description,
            BigDecimal amount,
            List<String> supportingTransactionIds,
            String categoryId,
            String actionRoute
    ) {}

    @Transactional(readOnly = true)
    public List<FinancialInsight> generate(PeriodRange range, String personId) {
        List<FinancialInsight> insights = new ArrayList<>();
        addCategorySpikeInsights(range, personId, insights);
        addUnusualTransactionInsights(range, personId, insights);
        addRepeatedMerchantInsights(range, personId, insights);
        addBudgetOverrunInsights(range, personId, insights);
        addUpcomingBillInsights(insights);
        addNeedsReviewInsight(personId, insights);
        return insights;
    }

    private void addCategorySpikeInsights(
            PeriodRange range, String personId, List<FinancialInsight> insights) {
        List<Map<String, Object>> current = engine.categoryBreakdown(range, personId);
        List<Map<String, Object>> prev = engine.categoryBreakdown(range.previous(), personId);
        Map<String, BigDecimal> prevMap = new HashMap<>();
        for (var r : prev) prevMap.put(String.valueOf(r.get("category_id")), toBd(r.get("total")));

        for (var r : current) {
            String catId = String.valueOf(r.get("category_id"));
            String catName = String.valueOf(r.get("category_name"));
            BigDecimal currAmt = toBd(r.get("total"));
            BigDecimal prevAmt = prevMap.getOrDefault(catId, BigDecimal.ZERO);
            if (prevAmt.compareTo(BigDecimal.ZERO) > 0 && currAmt.compareTo(prevAmt) > 0) {
                BigDecimal diff = currAmt.subtract(prevAmt);
                BigDecimal pct = diff.multiply(BigDecimal.valueOf(100))
                        .divide(prevAmt, 1, RoundingMode.HALF_UP);
                if (pct.compareTo(BigDecimal.valueOf(20)) >= 0) {
                    List<String> txIds = queryCategoryTxIds(catId, range, personId, 10);
                    String route = "/transactions?category=" + catId + "&from="
                            + range.startInclusive().toLocalDate() + "&to="
                            + range.endExclusive().minusSeconds(1).toLocalDate();
                    insights.add(new FinancialInsight(
                            "spike-" + catId, "CATEGORY_SPIKE", "WARNING",
                            catName + " spending up " + pct + "%",
                            "Spent ₹" + currAmt + " vs ₹" + prevAmt + " in previous period.",
                            diff, txIds, catId, route));
                }
            }
        }
    }

    private void addUnusualTransactionInsights(
            PeriodRange range, String personId, List<FinancialInsight> insights) {
        List<Object> avgArgs = new ArrayList<>();
        String pClause = personClause("t", personId, avgArgs);
        BigDecimal avg = engine.sum(
                "SELECT COALESCE(AVG(t.amount), 0) FROM transactions t "
                        + "WHERE t.status='CONFIRMED' AND t.type='EXPENSE'" + pClause,
                avgArgs.toArray());
        if (avg.compareTo(BigDecimal.ZERO) <= 0) return;

        BigDecimal threshold = avg.multiply(BigDecimal.valueOf(2.5));
        List<Object> args = new ArrayList<>();
        args.add(range.sqlStart());
        args.add(range.sqlEndExclusive());
        args.add(threshold);
        String pClause2 = personClause("t", personId, args);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT t.id, t.merchant, t.amount, t.category_id FROM transactions t "
                        + "WHERE t.status='CONFIRMED' AND t.type='EXPENSE' "
                        + "AND t.tx_date >= ? AND t.tx_date < ? AND t.amount >= ?" + pClause2
                        + " ORDER BY t.amount DESC LIMIT 3",
                args.toArray());
        for (var row : rows) {
            BigDecimal amt = toBd(row.get("amount"));
            String id = String.valueOf(row.get("id"));
            String merchant = String.valueOf(row.get("merchant"));
            String catId = row.get("category_id") != null ? String.valueOf(row.get("category_id")) : null;
            insights.add(new FinancialInsight(
                    "unusual-" + id, "UNUSUAL_EXPENSE", "INFO",
                    "Large expense at " + merchant,
                    "₹" + amt + " is more than 2.5x your typical expense average (₹" + avg + ").",
                    amt, List.of(id), catId, "/transactions?txId=" + id));
        }
    }

    private void addRepeatedMerchantInsights(
            PeriodRange range, String personId, List<FinancialInsight> insights) {
        List<Object> args = new ArrayList<>();
        args.add(range.sqlStart());
        args.add(range.sqlEndExclusive());
        String pClause = personClause("t", personId, args);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT UPPER(TRIM(t.merchant)) AS m, COUNT(*) AS cnt, SUM(t.amount) AS total "
                        + "FROM transactions t WHERE t.status='CONFIRMED' AND t.type='EXPENSE' "
                        + "AND t.merchant IS NOT NULL AND t.tx_date >= ? AND t.tx_date < ?" + pClause
                        + " GROUP BY UPPER(TRIM(t.merchant)) HAVING COUNT(*) >= 3 ORDER BY total DESC LIMIT 3",
                args.toArray());
        for (var r : rows) {
            String m = String.valueOf(r.get("m"));
            int cnt = ((Number) r.get("cnt")).intValue();
            BigDecimal total = toBd(r.get("total"));
            List<Object> txArgs = new ArrayList<>();
            txArgs.add(m);
            txArgs.add(range.sqlStart());
            txArgs.add(range.sqlEndExclusive());
            String txP = personClause("t", personId, txArgs);
            List<String> txIds = jdbc.queryForList(
                    "SELECT t.id FROM transactions t WHERE t.status='CONFIRMED' AND t.type='EXPENSE' "
                            + "AND UPPER(TRIM(t.merchant))=? AND t.tx_date>=? AND t.tx_date<?" + txP
                            + " ORDER BY t.tx_date DESC LIMIT 10",
                    String.class, txArgs.toArray());
            insights.add(new FinancialInsight(
                    "repeat-" + m, "REPEATED_MERCHANT", "INFO",
                    cnt + " charges from " + m,
                    "Total ₹" + total + " across " + cnt + " transactions in " + range.label() + ".",
                    total, txIds, null, "/transactions?merchant=" + m));
        }
    }

    private void addBudgetOverrunInsights(
            PeriodRange range, String personId, List<FinancialInsight> insights) {
        String ym = range.startInclusive().toLocalDate().toString().substring(0, 7);
        for (var b : budgetService.getBudgets(ym)) {
            if (b.percentage() >= 90.0) {
                List<String> txIds = queryCategoryTxIds(
                        b.categoryId(), PeriodRange.forYearMonth(ym), personId, 5);
                insights.add(new FinancialInsight(
                        "budget-" + b.categoryId(), "BUDGET_ALERT",
                        b.percentage() >= 100.0 ? "CRITICAL" : "WARNING",
                        b.categoryName() + " budget at " + b.percentage() + "%",
                        "Spent ₹" + b.actualSpent() + " of ₹" + b.budgetAmount() + " budgeted.",
                        b.actualSpent(), txIds, b.categoryId(), "/planning?tab=budgets&month=" + ym));
            }
        }
    }

    private void addUpcomingBillInsights(List<FinancialInsight> insights) {
        var dueSoon = billService.upcoming(15);
        if (!dueSoon.isEmpty()) {
            BigDecimal sum = dueSoon.stream().map(BillService.BillView::amount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            List<String> txIds = dueSoon.stream()
                    .flatMap(b -> b.candidatePaymentTxIds().stream())
                    .distinct().limit(10).toList();
            insights.add(new FinancialInsight(
                    "bills-15d", "UPCOMING_BILLS", "INFO",
                    dueSoon.size() + " bill(s) due in next 15 days",
                    "Total upcoming obligation: ₹" + sum.setScale(2, RoundingMode.HALF_UP) + ".",
                    sum, txIds, null, "/planning?tab=bills"));
        }
    }

    private void addNeedsReviewInsight(String personId, List<FinancialInsight> insights) {
        List<Object> args = new ArrayList<>();
        String pClause = personClause("t", personId, args);
        List<String> ids = jdbc.queryForList(
                "SELECT t.id FROM transactions t WHERE t.status = 'NEEDS_REVIEW'" + pClause
                        + " ORDER BY t.tx_date DESC LIMIT 20",
                String.class, args.toArray());
        if (!ids.isEmpty()) {
            insights.add(new FinancialInsight(
                    "needs-review", "ATTENTION_REQUIRED", "WARNING",
                    ids.size() + " transaction(s) awaiting review",
                    "Review low-confidence or uncategorized imports before they affect budgets.",
                    BigDecimal.ZERO, ids, null, "/transactions?tab=review"));
        }
    }

    private List<String> queryCategoryTxIds(
            String catId, PeriodRange range, String personId, int limit) {
        List<Object> args = new ArrayList<>();
        args.add(range.sqlStart());
        args.add(range.sqlEndExclusive());
        args.add(catId);
        args.add(catId);
        String pClause = personClause("t", personId, args);
        args.add(limit);
        // EXISTS keeps one row per transaction: PostgreSQL rejects DISTINCT ordered by an unselected column.
        return jdbc.queryForList(
                "SELECT t.id FROM transactions t "
                        + "WHERE t.status='CONFIRMED' AND t.type='EXPENSE' "
                        + "AND t.tx_date>=? AND t.tx_date<? "
                        + "AND (COALESCE(t.category_id,'UNCATEGORIZED')=? "
                        + "OR (t.is_split = TRUE AND EXISTS (SELECT 1 FROM transaction_splits s "
                        + "WHERE s.transaction_id = t.id AND s.category_id=?)))" + pClause
                        + " ORDER BY t.amount DESC LIMIT ?",
                String.class, args.toArray());
    }

    /**
     * Person filter plus the mandatory owner predicate. Every insight query goes through this
     * helper, so the owner argument is appended in the same order as its placeholder.
     */
    private static String personClause(String alias, String personId, List<Object> args) {
        String base = SqlFilterHelper.personClause(alias, personId, args);
        args.add(com.financetracker.ai.config.CurrentUser.requireUserId());
        return base + " AND " + alias + ".owner_user_id = ?";
    }

    private static BigDecimal toBd(Object v) {
        return SqlFilterHelper.toBigDecimal(v);
    }
}
