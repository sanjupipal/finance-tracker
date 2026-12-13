package com.financetracker.ai.controller;

import com.financetracker.ai.ai.prompt.ConversationService;
import com.financetracker.ai.dto.ChatMessageRequest;
import com.financetracker.ai.dto.ChatMessageResponse;
import com.financetracker.ai.service.assistant.FinancialAssistantService;
import jakarta.validation.Valid;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/chat")
@RequiredArgsConstructor
@Slf4j
public class FloatingChatController {

    private final FinancialAssistantService assistantService;
    private final ConversationService conversationService;

    @PostMapping("/widget")
    public ResponseEntity<ChatMessageResponse> processWidgetMessage(
            @Valid @RequestBody ChatMessageRequest request) {
        log.info("Processing finance chat message. conversationId={}, length={}",
                request.conversationId(), request.message().length());
        FinancialAssistantService.AssistantResponse res = assistantService.processUserQuery(
                request.message(), request.conversationId(), request.uiContext());
        return ResponseEntity.ok(new ChatMessageResponse(
                res.answer(), res.conversationId(), LocalDateTime.now(), true, null,
                res.routeType(), res.degradedMode(), res.appliedScope(),
                res.metrics(), res.citations(), res.chart()));
    }

    @GetMapping("/conversations/{id}/messages")
    public ResponseEntity<List<Map<String, Object>>> getConversationMessages(@PathVariable String id) {
        return ResponseEntity.ok(conversationService.getRecentMessagesView(id));
    }
}
