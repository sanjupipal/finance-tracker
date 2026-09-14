package com.financetracker.ai.dto;

import java.time.LocalDateTime;

public record ChatMessageResponse(
    String response,
    String conversationId,
    LocalDateTime timestamp,
    boolean success,
    String errorMessage
) {
    public static ChatMessageResponse success(String response, String conversationId) {
        return new ChatMessageResponse(response, conversationId, LocalDateTime.now(), true, null);
    }

    public static ChatMessageResponse error(String errorMessage) {
        return new ChatMessageResponse(null, null, LocalDateTime.now(), false, errorMessage);
    }
}
