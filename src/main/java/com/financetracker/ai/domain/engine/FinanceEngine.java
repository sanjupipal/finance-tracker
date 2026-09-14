package com.financetracker.ai.domain.engine;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class FinanceEngine {
    private final JdbcTemplate jdbc;
    public FinanceEngine(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public BigDecimal sum(String sql, Object... args) {
        BigDecimal v = jdbc.queryForObject(sql, BigDecimal.class, args);
        return v == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : v.setScale(2, RoundingMode.HALF_UP);
    }

    public Map<String, BigDecimal> monthlySummary(String yearMonth) {
        String like = yearMonth + "%";
        BigDecimal income = sum("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type='INCOME' AND status='CONFIRMED' AND tx_date LIKE ?", like);
        BigDecimal expense = sum("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type='EXPENSE' AND status='CONFIRMED' AND tx_date LIKE ?", like);
        BigDecimal savings = income.subtract(expense).setScale(2, RoundingMode.HALF_UP);
        BigDecimal rate = income.compareTo(BigDecimal.ZERO) == 0 ? BigDecimal.ZERO
            : savings.multiply(BigDecimal.valueOf(100)).divide(income, 2, RoundingMode.HALF_UP);
        return Map.of("income", income, "expense", expense, "savings", savings, "savingsRate", rate);
    }

    public List<Map<String, Object>> categoryBreakdown(String yearMonth) {
        return jdbc.queryForList("SELECT category_id, COALESCE(SUM(amount),0) AS total FROM transactions WHERE status='CONFIRMED' AND tx_date LIKE ? GROUP BY category_id", yearMonth + "%");
    }
}
