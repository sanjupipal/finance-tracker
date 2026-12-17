package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Validated input boundary for manual transaction creation. */
public record CreateTransactionRequest(
    @NotNull(message = "Amount is required")
    @DecimalMin(value = "0.01", message = "Amount must be positive")
    BigDecimal amount,

    @NotBlank(message = "Type is required")
    @Pattern(regexp = "INCOME|EXPENSE|INVESTMENT|TRANSFER|REFUND",
        message = "Type must be INCOME, EXPENSE, INVESTMENT, TRANSFER or REFUND")
    String type,

    @Size(max = 150, message = "Merchant must be at most 150 characters")
    String merchant,

    @Size(max = 50) String categoryId,
    @Size(max = 36) String personId,
    @Size(max = 36) String accountId,
    @Size(max = 1000) String notes,
    LocalDateTime txDate
) {
    public CreateTransactionRequest(
            BigDecimal amount, String type, String merchant,
            String categoryId, String personId, String accountId, String notes) {
        this(amount, type, merchant, categoryId, personId, accountId, notes, null);
    }
}
