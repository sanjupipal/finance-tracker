package com.financetracker.ai.service;

import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.GoalSummary;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.repository.jpa.GoalRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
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

    public DashboardService(FinanceEngine engine, JpaTransactionRepository transactions, GoalRepository goals) {
        this.engine = engine;
        this.transactions = transactions;
        this.goals = goals;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> monthlySummary(String yearMonth) {
        Map<String, BigDecimal> result = engine.monthlySummary(yearMonth);
        return Map.of(
            "yearMonth", yearMonth,
            "income", result.get("income"),
            "expense", result.get("expense"),
            "savings", result.get("savings"),
            "savingsRate", result.get("savingsRate")
        );
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> categoryBreakdown(String yearMonth) {
        return engine.categoryBreakdown(yearMonth);
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> recentTransactions(int limit) {
        return transactions
            .findAll(PageRequest.of(0, Math.max(1, limit), Sort.by(Sort.Direction.DESC, "txDate")))
            .map(DtoMapper::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<GoalSummary> goals() {
        return goals.findAll().stream().map(DtoMapper::toSummary).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> runway(String yearMonth) {
        Map<String, BigDecimal> summary = engine.monthlySummary(yearMonth);
        BigDecimal expense = summary.get("expense");
        BigDecimal savings = summary.get("savings");
        BigDecimal totalIncome = summary.get("income");
        BigDecimal liquidAssets = savings.max(BigDecimal.ZERO).add(totalIncome.multiply(BigDecimal.valueOf(3)));
        BigDecimal runwayMonths = expense.compareTo(BigDecimal.ZERO) == 0 ? BigDecimal.valueOf(12.00)
            : liquidAssets.divide(expense, 2, RoundingMode.HALF_UP);
        return Map.of(
            "liquidAssets", liquidAssets,
            "monthlyExpense", expense,
            "runwayMonths", runwayMonths
        );
    }
}
