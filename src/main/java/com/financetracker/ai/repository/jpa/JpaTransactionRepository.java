package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Transaction;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaTransactionRepository extends JpaRepository<Transaction, String> {
    List<Transaction> findByStatus(String status);
    long countByStatus(String status);
    List<Transaction> findByAmountAndMerchantAndTxDateAfter(
        BigDecimal amount, String merchant, LocalDateTime since);
    List<Transaction> findByMerchantContainingIgnoreCase(String merchant);
    Optional<Transaction> findByTxHash(String txHash);
    Optional<Transaction> findByAccountIdAndReferenceId(String accountId, String referenceId);
    Optional<Transaction> findFirstByGmailMessageId(String gmailMessageId);
    Optional<Transaction> findFirstByReferenceIdAndAmount(String referenceId, BigDecimal amount);
}
