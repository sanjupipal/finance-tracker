package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.EmailMessage;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmailMessageRepository extends JpaRepository<EmailMessage, String> {
    Optional<EmailMessage> findByConnectionIdAndGmailMessageId(String connectionId, String gmailMessageId);
    List<EmailMessage> findTop50ByConnectionIdOrderByReceivedAtDesc(String connectionId);
    List<EmailMessage> findByConnectionIdAndProcessingStatus(String connectionId, String processingStatus);
    long countByConnectionIdAndProcessingStatus(String connectionId, String processingStatus);
}
