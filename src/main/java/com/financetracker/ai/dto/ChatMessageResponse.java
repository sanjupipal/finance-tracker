package com.financetracker.ai.dto;

import com.financetracker.ai.ai.rag.RagModels.AppliedScope;
import com.financetracker.ai.ai.rag.RagModels.ChartData;
import com.financetracker.ai.ai.rag.RagModels.Citations;
import com.financetracker.ai.ai.rag.RagModels.MetricItem;
import java.time.LocalDateTime;
import java.util.List;

public record ChatMessageResponse(
    String response,
    String conversationId,
    LocalDateTime timestamp,
    boolean success,
    String errorMessage,
    String routeType,
    boolean degradedMode,
    AppliedScope appliedScope,
    List<MetricItem> metrics,
    Citations citations,
    ChartData chart
) {
    public ChatMessageResponse(
            String response, String conversationId, LocalDateTime timestamp,
            boolean success, String errorMessage) {
        this(response, conversationId, timestamp, success, errorMessage,
                null, false, null, List.of(), null, null);
    }

    public static ChatMessageResponse error(String errorMessage) {
        return new ChatMessageResponse(null, null, LocalDateTime.now(), false, errorMessage);
    }
}
