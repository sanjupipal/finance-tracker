package com.financetracker.ai.ai.rag;

public record ConversationFilterState(
        String periodType,
        String periodLabel,
        String startDate,
        String endDate,
        String personId,
        String categoryId,
        String merchant,
        String lastRouteType) {}
