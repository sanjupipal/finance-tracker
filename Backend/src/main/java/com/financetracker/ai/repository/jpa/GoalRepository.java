package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Goal;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GoalRepository extends JpaRepository<Goal, String> {
    List<Goal> findByStatus(String status);

    List<Goal> findAllByOwnerUserId(String ownerUserId);
}
