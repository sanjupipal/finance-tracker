package com.financetracker.ai.dto;

import java.math.BigDecimal;

public record ParsedTransaction(BigDecimal amount, String type, String merchant, String categoryId,
    String accountId, String personId, String referenceId, BigDecimal confidence, String notes) {}
