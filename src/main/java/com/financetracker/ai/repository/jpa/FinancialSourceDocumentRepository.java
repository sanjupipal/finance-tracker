package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FinancialSourceDocumentRepository extends JpaRepository<FinancialSourceDocument, String> {
    List<FinancialSourceDocument> findAllByOrderByCreatedAtDesc();
    boolean existsBySourceProviderAndProviderMessageId(String sourceProvider, String providerMessageId);
}
