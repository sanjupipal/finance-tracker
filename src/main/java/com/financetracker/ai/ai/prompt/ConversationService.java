package com.financetracker.ai.ai.prompt;

import com.financetracker.ai.domain.entity.ChatConversation;
import com.financetracker.ai.domain.entity.ChatMessage;
import com.financetracker.ai.domain.enums.MessageRole;
import com.financetracker.ai.repository.ChatConversationRepository;
import com.financetracker.ai.repository.ChatMessageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ConversationService {

    private static final int MAX_CONTEXT_MESSAGES = 20;

    private final ChatConversationRepository conversationRepository;
    private final ChatMessageRepository messageRepository;

    @Transactional
    public UUID getOrCreateConversation(String conversationId) {

        if (conversationId != null && !conversationId.isBlank()) {
            UUID id = parseConversationId(conversationId);

            if (conversationRepository.existsById(id)) {
                return id;
            }
        }

        ChatConversation conversation = ChatConversation.builder()
                .id(UUID.randomUUID())
                .build();

        return conversationRepository.save(conversation).getId();
    }

    @Transactional
    public void addUserMessage(UUID conversationId, String content) {
        saveMessage(conversationId, MessageRole.USER, content);
    }

    @Transactional
    public void addAssistantMessage(UUID conversationId, String content) {
        saveMessage(conversationId, MessageRole.ASSISTANT, content);
    }

    @Transactional(readOnly = true)
    public List<ChatMessage> getRecentMessages(UUID conversationId) {

        List<ChatMessage> messages =
                messageRepository
                        .findTop20ByConversationId(
                                conversationId
                        );

        Collections.reverse(messages);

        return messages;
    }

    private void saveMessage(
            UUID conversationId,
            MessageRole role,
            String content) {

        ChatConversation conversation =
                conversationRepository.findById(conversationId)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Conversation not found: " + conversationId
                                )
                        );

        ChatMessage message = ChatMessage.builder()
                .conversation(conversation)
                .role(role)
                .content(content)
                .build();

        messageRepository.save(message);
    }

    private UUID parseConversationId(String conversationId) {

        try {
            return UUID.fromString(conversationId);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException(
                    "Invalid conversation ID",
                    exception
            );
        }
    }
}