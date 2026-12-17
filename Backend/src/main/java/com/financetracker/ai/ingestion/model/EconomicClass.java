package com.financetracker.ai.ingestion.model;

/**
 * Canonical economic meaning of a financial transaction, independent of physical flow direction.
 * Prevents credit card bill settlements, refunds, reversals, and transfers from distorting
 * household income/expense analytics.
 */
public enum EconomicClass {
    INCOME("INCOME"),
    EXPENSE("EXPENSE"),
    INTERNAL_TRANSFER("TRANSFER"),
    EXTERNAL_TRANSFER("TRANSFER"),
    CREDIT_CARD_PAYMENT("TRANSFER"),
    REFUND("REFUND"),
    REVERSAL("REFUND"),
    BANK_CHARGE("EXPENSE"),
    INTEREST_RECEIVED("INCOME"),
    INTEREST_PAID("EXPENSE"),
    INVESTMENT("INVESTMENT"),
    LOAN_PRINCIPAL("LOAN_REPAYMENT"),
    LOAN_INTEREST("EXPENSE"),
    CASH_WITHDRAWAL("TRANSFER"),
    CASH_DEPOSIT("TRANSFER"),
    CASHBACK("REFUND"),
    TAX("EXPENSE"),
    UNKNOWN("EXPENSE");

    private final String legacyTransactionType;

    EconomicClass(String legacyTransactionType) {
        this.legacyTransactionType = legacyTransactionType;
    }

    /** Backwards-compatible mapping into legacy {@code transactions.type}. */
    public String toLegacyType() {
        return legacyTransactionType;
    }

    public boolean countsAsHouseholdIncome() {
        return this == INCOME || this == INTEREST_RECEIVED;
    }

    public boolean countsAsHouseholdExpense() {
        return this == EXPENSE || this == BANK_CHARGE || this == INTEREST_PAID
                || this == LOAN_INTEREST || this == TAX;
    }
}
