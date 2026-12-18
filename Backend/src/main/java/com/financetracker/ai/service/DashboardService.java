package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.GoalSummary;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.repository.jpa.GoalRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class DashboardService {
    private final FinanceEngine engine;
    private final JpaTransactionRepository transactions;
    private final GoalRepository goals;
    private final SafeToSpendCalculator safeToSpendCalculator;
    private final BudgetService budgetService;
    private final AccountService accountService;
    private final BillService billService;
    private InsightsService insightsService;
    private TransactionDetailHelper detailHelper;
    private NetWorthService netWorthService;

    @Autowired(required = false)
    public void setDetailHelper(TransactionDetailHelper detailHelper) {
        this.detailHelper = detailHelper;
    }

    @Autowired(required = false)
    public void setNetWorthService(NetWorthService netWorthService) {
        this.netWorthService = netWorthService;
    }

    public DashboardService(FinanceEngine engine, JpaTransactionRepository transactions, GoalRepository goals) {
        this(engine, transactions, goals, null, null, null, null, null);
    }

    @Autowired
    public DashboardService(
            FinanceEngine engine,
            JpaTransactionRepository transactions,
            GoalRepository goals,
            SafeToSpendCalculator safeToSpendCalculator,
            BudgetService budgetService,
            AccountService accountService,
            BillService billService,
            InsightsService insightsService) {
        this.engine = engine;
        this.transactions = transactions;
        this.goals = goals;
        this.safeToSpendCalculator = safeToSpendCalculator;
        this.budgetService = budgetService;
        this.accountService = accountService;
        this.billService = billService;
        this.insightsService = insightsService;
    }

    public record SafeToSpendResult(
            String mode,
            BigDecimal safeToSpend,
            BigDecimal liquidCash,
            BigDecimal unpaidBills,
            BigDecimal unpaidCardDues,
            BigDecimal budgetHeadroom,
            boolean deficit,
            boolean partialBalanceCoverage,
            List<String> untrackedAccounts,
            int windowDays,
            String explanation,
            boolean overdue,
            BigDecimal overdueAmount,
            List<OverdueDue> overdueItems
    ) {}

    /** A missed bill or card due; its amount is already part of the unpaid totals. */
    public record OverdueDue(String kind, String id, String name, BigDecimal amount, LocalDate dueDate) {}

    @Transactional(readOnly = true)
    public Map<String, Object> monthlySummary(String yearMonth) {
        Map<String, BigDecimal> result = engine.monthlySummary(yearMonth);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("yearMonth", yearMonth);
        out.put("income", result.get("income"));
        out.put("expense", result.get("expense"));
        out.put("grossExpense", result.getOrDefault("grossExpense", result.get("expense")));
        out.put("samePeriodRefunds", result.getOrDefault("samePeriodRefunds", BigDecimal.ZERO));
        out.put("priorPeriodRefunds", result.getOrDefault("priorPeriodRefunds", BigDecimal.ZERO));
        out.put("investments", result.getOrDefault("investments", BigDecimal.ZERO));
        out.put("transfers", result.getOrDefault("transfers", BigDecimal.ZERO));
        out.put("savings", result.get("savings"));
        out.put("savingsRate", result.get("savingsRate"));
        return out;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> categoryBreakdown(String yearMonth) {
        return engine.categoryBreakdown(yearMonth);
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> recentTransactions(int limit) {
        return recentTransactions(limit, null);
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> recentTransactions(int limit, String personId) {
        var page = transactions.findByOwnerUserId(CurrentUser.requireUserId(), PageRequest.of(0, Math.max(1, limit * 2),
                Sort.by(Sort.Direction.DESC, "txDate")));
        return page.stream()
                .filter(tx -> {
                    if (personId == null || personId.isBlank() || "ALL".equalsIgnoreCase(personId)) return true;
                    if ("SHARED".equalsIgnoreCase(personId)) return tx.getPersonId() == null;
                    return personId.equals(tx.getPersonId());
                })
                .limit(Math.max(1, limit))
                .map(tx -> detailHelper != null ? detailHelper.enrich(tx) : DtoMapper.toResponse(tx))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<GoalSummary> goals() {
        return goals.findAllByOwnerUserId(CurrentUser.requireUserId()).stream().map(DtoMapper::toSummary).toList();
    }

    @Transactional(readOnly = true)
    public SafeToSpendResult safeToSpend(int windowDays, String yearMonth, String personId) {
        if (safeToSpendCalculator == null) {
            return new SafeToSpendResult("UNCONFIGURED", null, null,
                    BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                    false, false, List.of(), windowDays, "Safe-to-Spend unavailable.",
                    false, BigDecimal.ZERO, List.of());
        }
        return safeToSpendCalculator.compute(windowDays, yearMonth, personId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> overview(
            String periodType, String value, String fromDate, String toDate, String personId) {
        PeriodRange range = PeriodRange.resolve(periodType, value, fromDate, toDate);
        PeriodRange prevRange = range.previous();
        Map<String, BigDecimal> current = engine.periodSummary(range, personId);
        Map<String, BigDecimal> previous = engine.periodSummary(prevRange, personId);

        BigDecimal currExp = current.get("expense");
        BigDecimal prevExp = previous.get("expense");
        BigDecimal expDelta = currExp.subtract(prevExp).setScale(2, RoundingMode.HALF_UP);
        BigDecimal expDeltaPct = prevExp.compareTo(BigDecimal.ZERO) == 0
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : expDelta.multiply(BigDecimal.valueOf(100)).divide(prevExp, 2, RoundingMode.HALF_UP);

        String ym = range.startInclusive().toLocalDate().toString().substring(0, 7);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("period", Map.of(
                "type", range.periodType(),
                "label", range.label(),
                "startDate", range.startInclusive().toLocalDate().toString(),
                "endDate", range.endExclusive().minusSeconds(1).toLocalDate().toString()
        ));
        out.put("summary", current);
        out.put("previousSummary", previous);
        out.put("expenseDelta", expDelta);
        out.put("expenseDeltaPct", expDeltaPct);
        out.put("breakdown", engine.categoryBreakdown(range, personId));
        out.put("trend", engine.monthlyTrend(6, personId));
        out.put("safeToSpend", safeToSpend(15, ym, personId));
        out.put("accounts", accountService != null ? accountService.overview(range, personId) : List.of());
        out.put("upcomingBills", billService != null ? billService.upcoming(15) : List.of());
        out.put("recurring", billService != null ? billService.detectRecurringPatterns() : List.of());
        out.put("budgets", budgetService != null ? budgetService.getBudgets(ym) : List.of());
        out.put("insights", insightsService != null ? insightsService.generate(range, personId) : List.of());
        out.put("goals", goals());
        out.put("recent", recentTransactions(10, personId));
        if (netWorthService != null) {
            out.put("netWorth", netWorthService.compute(personId));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> runway(String yearMonth) {
        SafeToSpendResult sts = safeToSpend(30, yearMonth, null);
        Map<String, BigDecimal> summary = engine.monthlySummary(yearMonth);
        BigDecimal expense = summary.get("expense");
        BigDecimal liquid = sts.liquidCash() != null ? sts.liquidCash() : BigDecimal.ZERO;
        BigDecimal runwayMonths = expense.compareTo(BigDecimal.ZERO) == 0
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : liquid.divide(expense, 2, RoundingMode.HALF_UP);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("liquidAssets", liquid);
        out.put("monthlyExpense", expense);
        out.put("runwayMonths", runwayMonths);
        out.put("safeToSpend", sts);
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> forecast(String yearMonth) {
        Map<String, BigDecimal> summary = engine.monthlySummary(yearMonth);
        BigDecimal income = summary.getOrDefault("income", BigDecimal.ZERO);
        BigDecimal expense = summary.getOrDefault("expense", BigDecimal.ZERO);
        LocalDate now = LocalDate.now();
        YearMonth ym = YearMonth.parse(yearMonth);
        YearMonth currentYm = YearMonth.from(now);
        int lengthOfMonth = ym.lengthOfMonth();
        int dayOfMonth = ym.equals(currentYm) ? now.getDayOfMonth()
                : (ym.isBefore(currentYm) ? lengthOfMonth : 0);
        BigDecimal projectedExpense = expense;
        if (dayOfMonth > 0 && dayOfMonth < lengthOfMonth) {
            projectedExpense = expense.multiply(BigDecimal.valueOf(lengthOfMonth))
                    .divide(BigDecimal.valueOf(dayOfMonth), 2, RoundingMode.HALF_UP);
        }
        BigDecimal projectedSavings = income.subtract(projectedExpense).setScale(2, RoundingMode.HALF_UP);
        return Map.of(
                "yearMonth", yearMonth,
                "currentExpense", expense.setScale(2, RoundingMode.HALF_UP),
                "projectedExpense", projectedExpense.setScale(2, RoundingMode.HALF_UP),
                "projectedSavings", projectedSavings,
                "daysElapsed", dayOfMonth,
                "totalDays", lengthOfMonth
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> assistantBriefing(String yearMonth) {
        String ym = (yearMonth != null && !yearMonth.isBlank())
                ? yearMonth : YearMonth.now().toString();
        return Map.of(
                "yearMonth", ym,
                "summary", monthlySummary(ym),
                "breakdown", categoryBreakdown(ym),
                "runway", runway(ym),
                "subscriptions", billService != null ? billService.subscriptionsAsMaps() : List.of());
    }
}
