package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreateBudgetRequest(
    @NotBlank(message = "Category ID is required")
    @Size(max = 50) String categoryId,

    @NotBlank(message = "Year-Month is required")
    @Pattern(regexp = "^\\d{4}-\\d{2}$", message = "Year-Month must be in YYYY-MM format")
    String yearMonth,

    @NotNull(message = "Budget amount is required")
    @DecimalMin(value = "0.01", message = "Budget amount must be positive")
    BigDecimal budgetAmount
) {}
