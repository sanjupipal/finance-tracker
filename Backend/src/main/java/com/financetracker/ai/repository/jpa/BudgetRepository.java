package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Budget;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BudgetRepository extends JpaRepository<Budget, String> {
    List<Budget> findByYearMonth(String yearMonth);
    Optional<Budget> findByCategoryIdAndYearMonth(String categoryId, String yearMonth);

    List<Budget> findByOwnerUserIdAndYearMonth(String ownerUserId, String yearMonth);
    Optional<Budget> findByOwnerUserIdAndCategoryIdAndYearMonth(String ownerUserId, String categoryId, String yearMonth);
}
