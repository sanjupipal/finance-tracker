package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.EmailAttachment;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmailAttachmentRepository extends JpaRepository<EmailAttachment, String> {
    List<EmailAttachment> findByEmailMessageId(String emailMessageId);
    List<EmailAttachment> findByConnectionIdOrderByCreatedAtDesc(String connectionId);
    List<EmailAttachment> findByConnectionIdAndStatusIn(String connectionId, List<String> statuses);
    Optional<EmailAttachment> findFirstByConnectionIdAndSha256Hash(String connectionId, String sha256Hash);
    Optional<EmailAttachment> findFirstByConnectionIdAndGmailMessageIdAndFileName(
            String connectionId, String gmailMessageId, String fileName);
}
