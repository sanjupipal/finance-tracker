package com.financetracker.ai.ingestion.email;

/** All 28 supported financial and non-financial email notification classifications. */
public enum EmailNotificationType {
    DEBIT_ALERT(true),
    CREDIT_ALERT(true),
    UPI_ALERT(true),
    IMPS_ALERT(true),
    NEFT_ALERT(true),
    RTGS_ALERT(true),
    ATM_WITHDRAWAL(true),
    DEBIT_CARD_PURCHASE(true),
    CREDIT_CARD_PURCHASE(true),
    CREDIT_CARD_PAYMENT(true),
    CREDIT_CARD_STATEMENT(false),
    BANK_STATEMENT(false),
    SALARY_CREDIT(true),
    INTEREST_CREDIT(true),
    REFUND_NOTIFICATION(true),
    REVERSAL_NOTIFICATION(true),
    FAILED_TRANSACTION(false),
    EMI_DEBIT(true),
    LOAN_REPAYMENT(true),
    INVESTMENT_CONFIRMATION(true),
    INSURANCE_PREMIUM(true),
    BANK_FEE(true),
    CASHBACK_NOTIFICATION(true),
    FOREX_ALERT(true),
    TRANSACTION_SUMMARY(false),
    MARKETING_EMAIL(false),
    OTP_SECURITY(false),
    NON_FINANCIAL(false);

    private final boolean ledgerTransactionEligible;

    EmailNotificationType(boolean ledgerTransactionEligible) {
        this.ledgerTransactionEligible = ledgerTransactionEligible;
    }

    /** Whether this email type represents an actual settled monetary transaction event. */
    public boolean isLedgerTransactionEligible() {
        return ledgerTransactionEligible;
    }
}
