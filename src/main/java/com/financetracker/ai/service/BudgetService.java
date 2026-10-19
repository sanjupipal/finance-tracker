package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.Budget;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.dto.BudgetResponse;
import com.financetracker.ai.dto.CreateBudgetRequest;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.jpa.BudgetRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class BudgetService {

    private final BudgetRepository budgetRepo;
    private final ReferenceRepository referenceRepo;
    private final FinanceEngine financeEngine;

    public BudgetService(BudgetRepository budgetRepo, ReferenceRepository referenceRepo, FinanceEngine financeEngine) {
        this.budgetRepo = budgetRepo;
        this.referenceRepo = referenceRepo;
        this.financeEngine = financeEngine;
    }

    @Transactional(readOnly = true)
    public List<BudgetResponse> getBudgets(String yearMonth) {
        if (yearMonth == null || yearMonth.isBlank()) {
            throw new IllegalArgumentException("yearMonth is required");
        }

        List<Budget> budgets = budgetRepo.findByYearMonth(yearMonth);
        List<Map<String, Object>> breakdown = financeEngine.categoryBreakdown(yearMonth);
        Map<String, BigDecimal> spendMap = breakdown.stream().collect(Collectors.toMap(
            row -> String.valueOf(row.get("category_id")),
            row -> {
                Object val = row.get("total");
                if (val instanceof BigDecimal bd) return bd.setScale(2, RoundingMode.HALF_UP);
                if (val instanceof Number num) return BigDecimal.valueOf(num.doubleValue()).setScale(2, RoundingMode.HALF_UP);
                return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            },
            (v1, v2) -> v1
        ));

        List<Map<String, Object>> categories = referenceRepo.categories();
        Map<String, String> categoryNames = categories.stream().collect(Collectors.toMap(
            c -> String.valueOf(c.get("id")),
            c -> String.valueOf(c.get("name")),
            (v1, v2) -> v1
        ));

        List<BudgetResponse> responses = new ArrayList<>();
        for (Budget b : budgets) {
            BigDecimal actualSpent = spendMap.getOrDefault(b.getCategoryId(), BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            BigDecimal remaining = b.getBudgetAmount().subtract(actualSpent).setScale(2, RoundingMode.HALF_UP);
            double percentage = 0.0;
            if (b.getBudgetAmount().compareTo(BigDecimal.ZERO) > 0) {
                percentage = actualSpent.multiply(BigDecimal.valueOf(100))
                    .divide(b.getBudgetAmount(), 2, RoundingMode.HALF_UP)
                    .doubleValue();
            }
            String catName = categoryNames.getOrDefault(b.getCategoryId(), b.getCategoryId());
            responses.add(new BudgetResponse(
                b.getId(),
                b.getCategoryId(),
                catName,
                b.getBudgetAmount(),
                actualSpent,
                remaining,
                percentage
            ));
        }
        return responses;
    }

    @Transactional
    public BudgetResponse createOrUpdate(CreateBudgetRequest request) {
        if (!referenceRepo.categoryExists(request.categoryId())) {
            throw new IllegalArgumentException("Category does not exist: " + request.categoryId());
        }

        Optional<Budget> existing = budgetRepo.findByCategoryIdAndYearMonth(request.categoryId(), request.yearMonth());
        Budget budget;
        if (existing.isPresent()) {
            budget = existing.get();
            budget.setBudgetAmount(request.budgetAmount().setScale(2, RoundingMode.HALF_UP));
        } else {
            budget = new Budget(
                UUID.randomUUID().toString(),
                request.categoryId(),
                request.yearMonth(),
                request.budgetAmount().setScale(2, RoundingMode.HALF_UP)
            );
        }
        budgetRepo.save(budget);

        List<Map<String, Object>> breakdown = financeEngine.categoryBreakdown(request.yearMonth());
        BigDecimal actualSpent = breakdown.stream()
            .filter(row -> request.categoryId().equals(row.get("category_id")))
            .map(row -> {
                Object val = row.get("total");
                if (val instanceof BigDecimal bd) return bd;
                if (val instanceof Number num) return BigDecimal.valueOf(num.doubleValue());
                return BigDecimal.ZERO;
            })
            .findFirst()
            .orElse(BigDecimal.ZERO)
            .setScale(2, RoundingMode.HALF_UP);

        BigDecimal remaining = budget.getBudgetAmount().subtract(actualSpent).setScale(2, RoundingMode.HALF_UP);
        double percentage = 0.0;
        if (budget.getBudgetAmount().compareTo(BigDecimal.ZERO) > 0) {
            percentage = actualSpent.multiply(BigDecimal.valueOf(100))
                .divide(budget.getBudgetAmount(), 2, RoundingMode.HALF_UP)
                .doubleValue();
        }

        List<Map<String, Object>> categories = referenceRepo.categories();
        String catName = categories.stream()
            .filter(c -> request.categoryId().equals(c.get("id")))
            .map(c -> String.valueOf(c.get("name")))
            .findFirst()
            .orElse(request.categoryId());

        return new BudgetResponse(
            budget.getId(),
            budget.getCategoryId(),
            catName,
            budget.getBudgetAmount(),
            actualSpent,
            remaining,
            percentage
        );
    }

    @Transactional
    public void delete(String id) {
        if (!budgetRepo.existsById(id)) {
            throw new IllegalArgumentException("Budget not found: " + id);
        }
        budgetRepo.deleteById(id);
    }

    @Transactional(readOnly = true)
    public Map<String, BigDecimal> zeroBasedSummary(String yearMonth) {
        List<BudgetResponse> budgets = getBudgets(yearMonth);
        BigDecimal totalAllocated = budgets.stream()
            .map(BudgetResponse::budgetAmount)
            .reduce(BigDecimal.ZERO, BigDecimal::add)
            .setScale(2, RoundingMode.HALF_UP);

        Map<String, BigDecimal> summary = financeEngine.monthlySummary(yearMonth);
        BigDecimal income = summary.getOrDefault("income", BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal unallocated = income.subtract(totalAllocated).setScale(2, RoundingMode.HALF_UP);

        return Map.of(
            "totalIncome", income,
            "totalAllocated", totalAllocated,
            "unallocated", unallocated
        );
    }
}
