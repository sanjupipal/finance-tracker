package com.financetracker.ai.ai.prompt;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ai.rag.ConversationFilterState;
import com.financetracker.ai.domain.entity.ChatConversation;
import com.financetracker.ai.domain.entity.ChatMessage;
import com.financetracker.ai.domain.enums.MessageRole;
import com.financetracker.ai.repository.ChatConversationRepository;
import com.financetracker.ai.repository.ChatMessageRepository;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ConversationService {

    private final ChatConversationRepository conversationRepository;
    private final ChatMessageRepository messageRepository;
    private final ObjectMapper objectMapper;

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

    @Transactional(readOnly = true)
    public ConversationFilterState getFilterState(UUID conversationId) {
        return conversationRepository.findById(conversationId)
                .map(ChatConversation::getActiveFiltersJson)
                .filter(json -> json != null && !json.isBlank())
                .map(json -> {
                    try {
                        return objectMapper.readValue(json, ConversationFilterState.class);
                    } catch (Exception e) {
                        return null;
                    }
                })
                .orElse(null);
    }

    @Transactional
    public void updateFilterState(UUID conversationId, ConversationFilterState state) {
        if (state == null) return;
        conversationRepository.findById(conversationId).ifPresent(conv -> {
            try {
                conv.setActiveFiltersJson(objectMapper.writeValueAsString(state));
                conversationRepository.save(conv);
            } catch (Exception ignored) { /* keep conversation functional */ }
        });
    }

    @Transactional
    public void addUserMessage(UUID conversationId, String content) {
        saveMessage(conversationId, MessageRole.USER, content, null);
    }

    @Transactional
    public void addAssistantMessage(UUID conversationId, String content) {
        saveMessage(conversationId, MessageRole.ASSISTANT, content, null);
    }

    @Transactional
    public void addAssistantMessage(UUID conversationId, String content, Object metadata) {
        String json = null;
        if (metadata != null) {
            try {
                json = objectMapper.writeValueAsString(metadata);
            } catch (Exception ignored) { /* metadata optional */ }
        }
        saveMessage(conversationId, MessageRole.ASSISTANT, content, json);
    }

    @Transactional(readOnly = true)
    public List<ChatMessage> getRecentMessages(UUID conversationId) {
        List<ChatMessage> messages = new ArrayList<>(
                messageRepository.findTop20ByConversationIdOrderBySeqNoDescCreatedAtMsDesc(conversationId));
        Collections.reverse(messages);
        return messages;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getRecentMessagesView(String conversationId) {
        UUID uuid = parseConversationId(conversationId);
        return getRecentMessages(uuid).stream().map(m -> {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("id", m.getId().toString());
            out.put("role", m.getRole().name());
            out.put("content", m.getContent());
            if (m.getMetadataJson() != null && !m.getMetadataJson().isBlank()) {
                try {
                    Map<String, Object> meta = objectMapper.readValue(
                            m.getMetadataJson(), new TypeReference<>() {});
                    out.putAll(meta);
                } catch (Exception ignored) { /* keep message readable */ }
            }
            return out;
        }).toList();
    }

    private void saveMessage(UUID conversationId, MessageRole role, String content, String metadataJson) {
        ChatConversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new IllegalArgumentException("Conversation not found: " + conversationId));
        int nextSeq = messageRepository.findMaxSeqNoByConversationId(conversationId) + 1;
        ChatMessage message = ChatMessage.builder()
                .conversation(conversation)
                .role(role)
                .content(content)
                .seqNo(nextSeq)
                .createdAtMs(System.currentTimeMillis())
                .metadataJson(metadataJson)
                .build();
        messageRepository.save(message);
    }

    private UUID parseConversationId(String conversationId) {
        try {
            return UUID.fromString(conversationId);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Invalid conversation ID", exception);
        }
    }
}
