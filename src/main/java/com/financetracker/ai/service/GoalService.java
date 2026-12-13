package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.Goal;
import com.financetracker.ai.dto.CreateGoalRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.GoalSummary;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.GoalRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class GoalService {
    private final GoalRepository goals;

    public GoalService(GoalRepository goals) {
        this.goals = goals;
    }

    @Transactional(readOnly = true)
    public List<GoalSummary> list() {
        return goals.findAll().stream().map(DtoMapper::toSummary).toList();
    }

    @Transactional
    public GoalSummary create(CreateGoalRequest req) {
        if (req.targetAmount() == null || req.targetAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Target must be positive");
        }
        var goal = new Goal(UUID.randomUUID().toString(), req.name(),
            req.targetAmount().setScale(2, RoundingMode.HALF_UP));
        goal.setMonthlyContribution(req.monthlyContribution() == null ? BigDecimal.ZERO
            : req.monthlyContribution().setScale(2, RoundingMode.HALF_UP));
        goal.setTargetDate(req.targetDate());
        return DtoMapper.toSummary(goals.save(goal));
    }

    @Transactional
    public GoalSummary update(String id, CreateGoalRequest req) {
        Goal goal = goals.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Goal not found: " + id));
        if (req.targetAmount() == null || req.targetAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Target must be positive");
        }
        goal.setName(req.name().trim());
        goal.setTargetAmount(req.targetAmount().setScale(2, RoundingMode.HALF_UP));
        goal.setMonthlyContribution(req.monthlyContribution() == null ? BigDecimal.ZERO
                : req.monthlyContribution().setScale(2, RoundingMode.HALF_UP));
        goal.setTargetDate(req.targetDate());
        syncCompletionStatus(goal);
        return DtoMapper.toSummary(goals.save(goal));
    }

    @Transactional
    public GoalSummary contribute(String id, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Contribution must be positive");
        }
        Goal goal = goals.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Goal not found: " + id));
        goal.setCurrentAmount(goal.getCurrentAmount().add(amount).setScale(2, RoundingMode.HALF_UP));
        syncCompletionStatus(goal);
        return DtoMapper.toSummary(goals.save(goal));
    }

    @Transactional
    public void delete(String id) {
        if (!goals.existsById(id)) throw new ResourceNotFoundException("Goal not found: " + id);
        goals.deleteById(id);
    }

    private static void syncCompletionStatus(Goal goal) {
        if (goal.getCurrentAmount() != null && goal.getTargetAmount() != null
                && goal.getCurrentAmount().compareTo(goal.getTargetAmount()) >= 0) {
            goal.setStatus("COMPLETED");
        } else if ("COMPLETED".equals(goal.getStatus())) {
            goal.setStatus("ACTIVE");
        }
    }
}
