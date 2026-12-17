package com.financetracker.ai.ingestion;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ParsedTransactionCandidate(
        LocalDateTime txDate,
        String datePrecision,
        BigDecimal amount,
        String currency,
        String type,
        String subtype,
        String merchant,
        String paymentMethod,
        String referenceId,
        String accountHint,
        String institution,
        String accountType,
        BigDecimal confidence,
        String rawText,
        String notes
) {}
