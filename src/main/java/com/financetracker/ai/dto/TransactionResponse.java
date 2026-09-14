package com.financetracker.ai.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Read-model DTO for transactions. Entities never leave the service layer. */
public record TransactionResponse(
    String id,
    LocalDateTime txDate,
    BigDecimal amount,
    String currency,
    String type,
    String merchant,
    String categoryId,
    String categoryName,
    String personId,
    String accountId,
    String source,
    BigDecimal confidence,
    String status,
    String notes
) {}
