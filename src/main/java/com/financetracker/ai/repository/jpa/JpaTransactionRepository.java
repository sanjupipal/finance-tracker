package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Transaction;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

// Jpa-suffix is temporary: the legacy JdbcTemplate repository.TransactionRepository
// still owns writes. It will be renamed/retired as domains migrate (strangler).
public interface JpaTransactionRepository extends JpaRepository<Transaction, String> {
    List<Transaction> findByStatus(String status);
    List<Transaction> findByAmountAndMerchantAndTxDateAfter(
        BigDecimal amount, String merchant, LocalDateTime since);
    List<Transaction> findByMerchantContainingIgnoreCase(String merchant);
}
