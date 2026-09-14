package com.financetracker.ai.domain.model;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record TransactionRow(String id, LocalDateTime txDate, BigDecimal amount, String currency,
    String type, String merchant, String categoryId, String personId, String accountId,
    String paymentMethod, String referenceId, String source, String rawMessageId,
    BigDecimal confidence, String status, String notes) {}
