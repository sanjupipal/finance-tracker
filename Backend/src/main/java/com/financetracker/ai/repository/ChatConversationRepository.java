package com.financetracker.ai.repository;
import com.financetracker.ai.domain.entity.ChatConversation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface ChatConversationRepository
        extends JpaRepository<ChatConversation, UUID> {
}