package com.financetracker.ai.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Lightweight read-model views for page rendering. */
public final class Views {

    private Views() {}

    public record CategoryView(String id, String name, String groupType) {}
    public record PersonView(String id, String name, BigDecimal monthlyIncome) {}
    public record AccountView(
            String id,
            String name,
            String institution,
            String accountType,
            String personId,
            BigDecimal currentBalance,
            BigDecimal creditLimit,
            boolean includeInSafeToSpend) {
        public AccountView(String id, String name, String institution, String accountType) {
            this(id, name, institution, accountType, null, null, null, true);
        }
    }
    public record RuleView(
            String id, String pattern, String merchantName, String categoryId, String categoryName) {
        public RuleView(String pattern, String merchantName, String categoryId) {
            this(null, pattern, merchantName, categoryId, null);
        }
    }
    public record InvestmentView(
            String id,
            LocalDate investmentDate,
            String name,
            String type,
            BigDecimal contributionAmount,
            String personId,
            String accountId,
            String notes) {
        public InvestmentView(
                LocalDate investmentDate, String name, String type, BigDecimal contributionAmount) {
            this(null, investmentDate, name, type, contributionAmount, null, null, null);
        }
    }
    public record ImportBatchView(String source, int totalMessages, int successfulMessages,
        int reviewMessages, String status, int accountsCreated, int rulesCreated) {}
}
