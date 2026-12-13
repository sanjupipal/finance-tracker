package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.TransactionSplit;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TransactionSplitRepository extends JpaRepository<TransactionSplit, String> {
    List<TransactionSplit> findByTransactionIdOrderByCreatedAtAsc(String transactionId);
    void deleteByTransactionId(String transactionId);
}
