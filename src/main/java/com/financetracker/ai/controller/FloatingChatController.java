package com.financetracker.ai.controller;

import com.financetracker.ai.dto.ChatMessageRequest;
import com.financetracker.ai.dto.ChatMessageResponse;
import com.financetracker.ai.service.assistant.FinancialAssistantService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/chat")
public class FloatingChatController {

    private static final Logger log = LoggerFactory.getLogger(FloatingChatController.class);
    private final FinancialAssistantService assistantService;

    public FloatingChatController(FinancialAssistantService assistantService) {
        this.assistantService = assistantService;
    }

    @PostMapping("/widget")
    public ResponseEntity<ChatMessageResponse> processWidgetMessage(
            @Valid @RequestBody ChatMessageRequest request) {
        try {
            log.info("Received floating widget message length: {}", request.message().length());
            String aiAnswer = assistantService.processUserQuery(request.message(), request.conversationId());
            return ResponseEntity.ok(ChatMessageResponse.success(aiAnswer, request.conversationId()));
        } catch (Exception ex) {
            log.error("Error processing widget chat message", ex);
            return ResponseEntity.ok(ChatMessageResponse.error(
                "Unable to reach financial assistant. Please check your system AI configuration or try again."));
        }
    }
}
