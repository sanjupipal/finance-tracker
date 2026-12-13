package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Validated payload for updating or correcting an existing transaction (NEEDS_REVIEW or CONFIRMED). */
public record UpdateTransactionRequest(
        LocalDateTime txDate,

        @DecimalMin(value = "0.01", message = "Amount must be positive")
        BigDecimal amount,

        @Pattern(regexp = "INCOME|EXPENSE|INVESTMENT|TRANSFER|REFUND|CASH_WITHDRAWAL|CASH_DEPOSIT|CC_PAYMENT|LOAN_REPAYMENT",
                message = "Invalid transaction type")
        String type,

        @Size(max = 50) String subtype,
        @Size(max = 150) String merchant,
        @Size(max = 50) String categoryId,
        @Size(max = 36) String personId,
        @Size(max = 36) String accountId,
        @Size(max = 36) String linkedTransactionId,
        @Size(max = 1000) String notes,
        @Pattern(regexp = "CONFIRMED|NEEDS_REVIEW|REJECTED") String status,
        Boolean saveRule,
        List<String> tags
) {}
