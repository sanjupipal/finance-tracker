package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record SplitItemRequest(
        @NotBlank(message = "Category is required")
        @Size(max = 50)
        String categoryId,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Split amount must be positive")
        BigDecimal amount,

        @Size(max = 500)
        String notes
) {}
