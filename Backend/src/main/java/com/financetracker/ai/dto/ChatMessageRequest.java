package com.financetracker.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public record ChatMessageRequest(
    @NotBlank(message = "Message content cannot be empty")
    String message,
    String conversationId,
    List<HistoryMessage> history,
    UiContext uiContext
) {
    public ChatMessageRequest(String message, String conversationId, List<HistoryMessage> history) {
        this(message, conversationId, history, null);
    }

    public record HistoryMessage(String role, String content) {}

    public record UiContext(
        @Size(max = 36) String personId,
        @Size(max = 20) String periodType,
        @Size(max = 20) String yearMonth,
        @Size(max = 50) String categoryId,
        @Size(max = 100) String sourceRoute,
        Boolean resetScope,
        @Size(max = 20) String fromDate,
        @Size(max = 20) String toDate
    ) {
        public UiContext(String personId, String periodType, String yearMonth,
                String categoryId, String sourceRoute, Boolean resetScope) {
            this(personId, periodType, yearMonth, categoryId, sourceRoute, resetScope, null, null);
        }
    }
}
