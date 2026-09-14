package com.financetracker.ai.service;

import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.GoalSummary;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.repository.jpa.GoalRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class DashboardService {
    private final JpaTransactionRepository transactions;
    private final GoalRepository goals;

    public DashboardService(JpaTransactionRepository transactions, GoalRepository goals) {
        this.transactions = transactions;
        this.goals = goals;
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
}
