package com.financetracker.ai.rules;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ParsedDraft(
        BigDecimal amount,
        String merchant,
        String type,
        String accountHint,
        String institution,
        String accountType,
        LocalDateTime txDate,
        String datePrecision,
        String referenceId,
        String paymentMethod,
        String subtype) {

    public ParsedDraft(BigDecimal amount, String merchant, String type) {
        this(amount, merchant, type, null, null, null, null, "SOURCE_FALLBACK", null, null, null);
    }

    public ParsedDraft(BigDecimal amount, String merchant, String type,
                       String accountHint, String institution, String accountType) {
        this(amount, merchant, type, accountHint, institution, accountType,
                null, "SOURCE_FALLBACK", null, null, null);
    }
}
