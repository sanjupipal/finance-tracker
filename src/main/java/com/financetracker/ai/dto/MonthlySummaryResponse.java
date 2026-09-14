package com.financetracker.ai.dto;

import java.math.BigDecimal;

public record MonthlySummaryResponse(String yearMonth, BigDecimal income, BigDecimal expense,
    BigDecimal savings, BigDecimal savingsRate) {}
