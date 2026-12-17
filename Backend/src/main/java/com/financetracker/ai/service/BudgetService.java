package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.SqlFilterHelper;
import com.financetracker.ai.domain.entity.Bill;
import com.financetracker.ai.domain.entity.Budget;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.dto.BudgetResponse;
import com.financetracker.ai.dto.CreateBudgetRequest;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.jpa.BillRepository;
import com.financetracker.ai.repository.jpa.BudgetRepository;
import com.financetracker.ai.repository.jpa.GoalRepository;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class BudgetService {

    private final BudgetRepository budgetRepo;
    private final ReferenceRepository referenceRepo;
    private final FinanceEngine financeEngine;
    private BillRepository billRepo;
    private GoalRepository goalRepo;
    private HouseholdPreferenceRepository prefRepo;

    @Autowired(required = false)
    public void setPlanningRepos(BillRepository billRepo, GoalRepository goalRepo) {
        this.billRepo = billRepo;
        this.goalRepo = goalRepo;
    }

    @Autowired(required = false)
    public void setPrefRepo(HouseholdPreferenceRepository prefRepo) {
        this.prefRepo = prefRepo;
    }

    public BudgetService(BudgetRepository budgetRepo, ReferenceRepository referenceRepo,
                         FinanceEngine financeEngine) {
        this.budgetRepo = budgetRepo;
        this.referenceRepo = referenceRepo;
        this.financeEngine = financeEngine;
    }

    @Transactional(readOnly = true)
    public List<BudgetResponse> getBudgets(String yearMonth) {
        if (yearMonth == null || yearMonth.isBlank()) {
            throw new IllegalArgumentException("yearMonth is required");
        }
        List<Budget> budgets = budgetRepo.findByOwnerUserIdAndYearMonth(CurrentUser.requireUserId(), yearMonth);
        Map<String, BigDecimal> spendMap = toSpendMap(financeEngine.categoryBreakdown(yearMonth));
        Map<String, String> categoryNames = referenceRepo.categories().stream().collect(Collectors.toMap(
                c -> String.valueOf(c.get("id")),
                c -> String.valueOf(c.get("name")),
                (v1, v2) -> v1
        ));

        List<BudgetResponse> responses = new ArrayList<>();
        for (Budget b : budgets) {
            BigDecimal actualSpent = spendMap.getOrDefault(b.getCategoryId(),
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            responses.add(toResponse(b, categoryNames.getOrDefault(b.getCategoryId(), b.getCategoryId()), actualSpent));
        }
        return responses;
    }

    @Transactional
    public BudgetResponse createOrUpdate(CreateBudgetRequest request) {
        if (!referenceRepo.categoryExists(request.categoryId())) {
            throw new IllegalArgumentException("Category does not exist: " + request.categoryId());
        }
        Optional<Budget> existing = budgetRepo.findByOwnerUserIdAndCategoryIdAndYearMonth(
                CurrentUser.requireUserId(), request.categoryId(), request.yearMonth());
        Budget budget = existing.orElseGet(() -> new Budget(
                UUID.randomUUID().toString(), request.categoryId(), request.yearMonth(),
                request.budgetAmount().setScale(2, RoundingMode.HALF_UP)));
        budget.setBudgetAmount(request.budgetAmount().setScale(2, RoundingMode.HALF_UP));
        budgetRepo.save(budget);

        Map<String, BigDecimal> spendMap = toSpendMap(financeEngine.categoryBreakdown(request.yearMonth()));
        BigDecimal actualSpent = spendMap.getOrDefault(request.categoryId(),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        String catName = referenceRepo.categories().stream()
                .filter(c -> request.categoryId().equals(c.get("id")))
                .map(c -> String.valueOf(c.get("name")))
                .findFirst().orElse(request.categoryId());
        return toResponse(budget, catName, actualSpent);
    }

    @Transactional
    public List<BudgetResponse> copyFromPreviousMonth(String targetYearMonth) {
        YearMonth target = YearMonth.parse(targetYearMonth);
        String prevYm = target.minusMonths(1).toString();
        String owner = CurrentUser.requireUserId();
        List<Budget> prevBudgets = budgetRepo.findByOwnerUserIdAndYearMonth(owner, prevYm);
        for (Budget prev : prevBudgets) {
            if (budgetRepo.findByOwnerUserIdAndCategoryIdAndYearMonth(owner, prev.getCategoryId(), targetYearMonth).isEmpty()) {
                budgetRepo.save(new Budget(UUID.randomUUID().toString(), prev.getCategoryId(),
                        targetYearMonth, prev.getBudgetAmount()));
            }
        }
        return getBudgets(targetYearMonth);
    }

    @Transactional
    public void delete(String id) {
        Budget budget = OwnedAccess.require(budgetRepo.findById(id), Budget::getOwnerUserId, "Budget", id);
        budgetRepo.delete(budget);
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
        BigDecimal configuredIncome = sumConfiguredPersonIncome();
        BigDecimal planningIncome = income.max(configuredIncome).setScale(2, RoundingMode.HALF_UP);
        BigDecimal committedBills = sumUpcomingMonthlyBills();
        BigDecimal goalTargets = sumActiveGoalContributions();
        BigDecimal unallocated = planningIncome.subtract(totalAllocated)
                .subtract(committedBills).subtract(goalTargets).setScale(2, RoundingMode.HALF_UP);
        HouseholdPreference hp = prefRepo != null ? prefRepo.findById("DEFAULT").orElse(null) : null;
        int needsPct = hp != null ? hp.getNeedsPct() : 50;
        int wantsPct = hp != null ? hp.getWantsPct() : 30;
        int invPct = hp != null ? hp.getInvestmentsPct() : 20;

        return Map.of(
                "totalIncome", income,
                "configuredIncome", configuredIncome,
                "planningIncome", planningIncome,
                "totalAllocated", totalAllocated,
                "committedBills", committedBills,
                "goalTargets", goalTargets,
                "unallocated", unallocated,
                "needsTarget", pctOf(planningIncome, needsPct),
                "wantsTarget", pctOf(planningIncome, wantsPct),
                "investmentsTarget", pctOf(planningIncome, invPct)
        );
    }

    private static BigDecimal pctOf(BigDecimal base, int pct) {
        return base.multiply(BigDecimal.valueOf(pct))
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
    }

    private BigDecimal sumConfiguredPersonIncome() {
        try {
            return referenceRepo.persons().stream()
                    .map(p -> toBd(p.get("monthly_income")))
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        } catch (Exception e) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
    }

    private BigDecimal sumUpcomingMonthlyBills() {
        if (billRepo == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return billRepo.findByOwnerUserIdOrderByNextDueDateAsc(CurrentUser.requireUserId()).stream()
                .filter(b -> !"PAUSED".equalsIgnoreCase(b.getStatus())
                        && !"SKIPPED".equalsIgnoreCase(b.getStatus())
                        && !"ONE_TIME".equalsIgnoreCase(b.getCadence()))
                .map(Bill::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal sumActiveGoalContributions() {
        if (goalRepo == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return goalRepo.findAllByOwnerUserId(CurrentUser.requireUserId()).stream()
                .filter(g -> !"COMPLETED".equalsIgnoreCase(g.getStatus()))
                .map(g -> g.getMonthlyContribution() != null ? g.getMonthlyContribution() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal toBd(Object val) {
        return SqlFilterHelper.toBigDecimal(val);
    }

    private static Map<String, BigDecimal> toSpendMap(List<Map<String, Object>> breakdown) {
        return breakdown.stream().collect(Collectors.toMap(
                row -> String.valueOf(row.get("category_id")),
                row -> toBd(row.get("total")),
                (v1, v2) -> v1
        ));
    }

    private static BudgetResponse toResponse(Budget b, String catName, BigDecimal actualSpent) {
        BigDecimal remaining = b.getBudgetAmount().subtract(actualSpent).setScale(2, RoundingMode.HALF_UP);
        double percentage = 0.0;
        if (b.getBudgetAmount().compareTo(BigDecimal.ZERO) > 0) {
            percentage = actualSpent.multiply(BigDecimal.valueOf(100))
                    .divide(b.getBudgetAmount(), 2, RoundingMode.HALF_UP)
                    .doubleValue();
        }
        return new BudgetResponse(b.getId(), b.getCategoryId(), catName,
                b.getBudgetAmount(), actualSpent, remaining, percentage);
    }
}
