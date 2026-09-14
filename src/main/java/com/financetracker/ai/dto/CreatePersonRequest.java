package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreatePersonRequest(
    @NotBlank(message = "Name is required")
    @Size(max = 100) String name,

    @NotNull(message = "Income is required")
    @DecimalMin(value = "0.00", message = "Income cannot be negative")
    BigDecimal monthlyIncome
) {}
