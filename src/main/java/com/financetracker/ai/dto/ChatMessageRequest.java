package com.financetracker.ai.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.List;

public record ChatMessageRequest(
    @NotBlank(message = "Message content cannot be empty")
    String message,
    String conversationId,
    List<HistoryMessage> history
) {
    public record HistoryMessage(String role, String content) {}
}
