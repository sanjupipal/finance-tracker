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
    Optional<Transaction> findByTxHashAndOwnerUserId(String txHash, String ownerUserId);
    Optional<Transaction> findByAccountIdAndReferenceIdAndOwnerUserId(String accountId, String referenceId, String ownerUserId);
    List<Transaction> findAllByOwnerUserId(String ownerUserId);
    Optional<Transaction> findFirstByGmailMessageId(String gmailMessageId);
    Optional<Transaction> findFirstByReferenceIdAndAmount(String referenceId, BigDecimal amount);

    List<Transaction> findByStatusAndOwnerUserId(String status, String ownerUserId);
    org.springframework.data.domain.Page<Transaction> findByOwnerUserId(String ownerUserId, org.springframework.data.domain.Pageable pageable);
    long countByStatusAndOwnerUserId(String status, String ownerUserId);
}
