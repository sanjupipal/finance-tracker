package com.financetracker.ai.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Read-model DTO for goal progress display. */
public record GoalSummary(
    String id,
    String name,
    BigDecimal targetAmount,
    BigDecimal currentAmount,
    BigDecimal monthlyContribution,
    LocalDate targetDate,
    String status
) {
    public GoalSummary(
            String id, String name, BigDecimal targetAmount,
            BigDecimal currentAmount, BigDecimal monthlyContribution, String status) {
        this(id, name, targetAmount, currentAmount, monthlyContribution, null, status);
    }
}
