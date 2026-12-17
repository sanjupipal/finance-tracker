package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.TransactionTag;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface TransactionTagRepository extends JpaRepository<TransactionTag, TransactionTag.Key> {
    List<TransactionTag> findByTransactionId(String transactionId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM TransactionTag tt WHERE tt.transactionId = ?1")
    void deleteByTransactionId(String transactionId);
}
