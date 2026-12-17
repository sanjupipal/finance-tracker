package com.financetracker.ai.repository;

import com.financetracker.ai.domain.entity.ChatMessage;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {

    List<ChatMessage> findTop20ByConversationIdOrderBySeqNoDescCreatedAtMsDesc(UUID conversationId);

    @Query("SELECT COALESCE(MAX(m.seqNo), 0) FROM ChatMessage m WHERE m.conversation.id = :convId")
    int findMaxSeqNoByConversationId(@Param("convId") UUID convId);
}
