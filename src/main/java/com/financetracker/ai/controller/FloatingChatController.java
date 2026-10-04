package com.financetracker.ai.controller;

import com.financetracker.ai.dto.ChatMessageRequest;
import com.financetracker.ai.dto.ChatMessageResponse;
import com.financetracker.ai.service.assistant.FinancialAssistantService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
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

    @PostMapping("/widget")
    public ResponseEntity<ChatMessageResponse> processWidgetMessage(
            @Valid @RequestBody ChatMessageRequest request) {

        try {

            log.info(
                    "Processing finance chat message. conversationId={}, length={}",
                    request.conversationId(),
                    request.message().length()
            );

            FinancialAssistantService.AssistantResponse response =
                    assistantService.processUserQuery(
                            request.message(),
                            request.conversationId()
                    );

            return ResponseEntity.ok(
                    ChatMessageResponse.success(
                            response.answer(),
                            response.conversationId()
                    )
            );

        } catch (Exception exception) {

            log.error(
                    "Error processing finance chat message",
                    exception
            );

            return ResponseEntity.internalServerError()
                    .body(
                            ChatMessageResponse.error(
                                    "Unable to reach financial assistant. Please try again."
                            )
                    );
        }
    }
}