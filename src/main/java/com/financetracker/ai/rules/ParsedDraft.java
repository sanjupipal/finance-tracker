package com.financetracker.ai.rules;

import java.math.BigDecimal;

public record ParsedDraft(BigDecimal amount, String merchant, String type) {}
