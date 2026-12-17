package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.StatementImportRow;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StatementImportRowRepository extends JpaRepository<StatementImportRow, String> {
    List<StatementImportRow> findByStatementImportIdOrderByRowIndexAsc(String statementImportId);
}
