package com.financetracker.ai.rules;

import java.math.BigDecimal;

public record ParsedDraft(
        BigDecimal amount,
        String merchant,
        String type,
        String accountHint,
        String institution,
        String accountType) {

    /** Convenience constructor for simple cases (no account context). */
    public ParsedDraft(BigDecimal amount, String merchant, String type) {
        this(amount, merchant, type, null, null, null);
    }
}
