package com.financetracker.ai.dto;

import java.math.BigDecimal;

public record BudgetResponse(
    String id,
    String categoryId,
    String categoryName,
    BigDecimal budgetAmount,
    BigDecimal actualSpent,
    BigDecimal remaining,
    double percentage
) {}
