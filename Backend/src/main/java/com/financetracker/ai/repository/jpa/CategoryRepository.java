package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Category;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryRepository extends JpaRepository<Category, String> {
    List<Category> findByGroupType(String groupType);
}
