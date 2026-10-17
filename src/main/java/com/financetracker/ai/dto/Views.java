package com.financetracker.ai.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Lightweight read-model views for page rendering. */
public final class Views {

    private Views() {}

    public record CategoryView(String id, String name, String groupType) {}
    public record PersonView(String id, String name, BigDecimal monthlyIncome) {}
    public record AccountView(String id, String name, String institution, String accountType) {}
    public record RuleView(String pattern, String merchantName, String categoryId) {}
    public record InvestmentView(LocalDate investmentDate, String name, String type, BigDecimal contributionAmount) {}
    public record ImportBatchView(String source, int totalMessages, int successfulMessages,
        int reviewMessages, String status, int accountsCreated, int rulesCreated) {}
}
