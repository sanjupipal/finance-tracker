package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.SourceTransactionEvidence;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SourceTransactionEvidenceRepository extends JpaRepository<SourceTransactionEvidence, String> {
    List<SourceTransactionEvidence> findByTransactionIdOrderByCreatedAtAsc(String transactionId);
    List<SourceTransactionEvidence> findByEmailMessageId(String emailMessageId);
    List<SourceTransactionEvidence> findByExternalRef(String externalRef);
}
