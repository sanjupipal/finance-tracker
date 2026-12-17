package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FinancialSourceDocumentRepository extends JpaRepository<FinancialSourceDocument, String> {
    List<FinancialSourceDocument> findAllByOrderByCreatedAtDesc();
    List<FinancialSourceDocument> findByConnectionId(String connectionId);
    boolean existsBySourceProviderAndProviderMessageId(String sourceProvider, String providerMessageId);
    Optional<FinancialSourceDocument> findBySourceProviderAndProviderMessageId(
            String sourceProvider, String providerMessageId);
}
