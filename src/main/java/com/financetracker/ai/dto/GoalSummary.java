package com.financetracker.ai.dto;

import java.math.BigDecimal;

/** Read-model DTO for goal progress display. */
public record GoalSummary(
    String id,
    String name,
    BigDecimal targetAmount,
    BigDecimal currentAmount,
    BigDecimal monthlyContribution,
    String status
) {}
