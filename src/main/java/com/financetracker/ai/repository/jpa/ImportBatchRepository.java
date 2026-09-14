package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.ImportBatch;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ImportBatchRepository extends JpaRepository<ImportBatch, String> {
    List<ImportBatch> findByStatus(String status);
    List<ImportBatch> findAllByOrderByStartedAtDesc();
}
