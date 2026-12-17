package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.StatementImport;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StatementImportRepository extends JpaRepository<StatementImport, String> {
    List<StatementImport> findAllByOrderByCreatedAtDesc();
    List<StatementImport> findByFileSha256OrderByCreatedAtDesc(String fileSha256);
}
