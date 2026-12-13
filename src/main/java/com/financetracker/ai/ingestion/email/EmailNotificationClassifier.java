package com.financetracker.ai.ingestion.email;

import com.financetracker.ai.ingestion.model.EconomicClass;
import com.financetracker.ai.ingestion.model.FlowDirection;
import java.util.Locale;

/**
 * Classifies emails into 28 semantic notification types and separates FlowDirection (INFLOW/OUTFLOW)
 * from EconomicClass (INCOME/EXPENSE/CREDIT_CARD_PAYMENT/REFUND/INVESTMENT/etc.).
 */
public final class EmailNotificationClassifier {

    public record SemanticsDecision(
            EmailNotificationType notificationType,
            FlowDirection flowDirection,
            EconomicClass economicClass,
            double confidence) {}

    private EmailNotificationClassifier() {}

    public static SemanticsDecision classify(String subject, String body) {
        String s = subject != null ? subject.toLowerCase(Locale.ROOT) : "";
        String b = body != null ? body.toLowerCase(Locale.ROOT) : "";
        String combined = s + " \n " + b;

        if (containsAny(combined, "one time password", " otp ", "otp:", "otp is", "verification code",
                "mpin", "reset your password", "security alert", "2fa code")) {
            return new SemanticsDecision(EmailNotificationType.OTP_SECURITY, FlowDirection.UNKNOWN, EconomicClass.UNKNOWN, 0.98);
        }
        if (containsAny(combined, "transaction failed", "payment failed", "was declined", "unsuccessful",
                "could not be processed", "transaction declined", "insufficient balance", "timed out")) {
            return new SemanticsDecision(EmailNotificationType.FAILED_TRANSACTION, FlowDirection.UNKNOWN, EconomicClass.UNKNOWN, 0.95);
        }
        if (containsAny(combined, "pre-approved", "apply now", "exclusive offer", "upgrade your card",
                "special loan offer", "win up to", "personal loan upto", "zero annual fee")
                && !containsAny(combined, "has been debited", "has been credited", "was charged", "was spent")) {
            return new SemanticsDecision(EmailNotificationType.MARKETING_EMAIL, FlowDirection.UNKNOWN, EconomicClass.UNKNOWN, 0.92);
        }

        boolean isStatementOnly = (containsAny(combined, "e-statement", "monthly statement", "statement generated",
                "credit card statement", "your statement for")
                && !containsAny(combined, "has been debited", "has been credited", "payment of", "was charged", "was spent"));
        if (isStatementOnly) {
            boolean isCardStmt = containsAny(combined, "credit card", "minimum due", "total amount due");
            return new SemanticsDecision(
                    isCardStmt ? EmailNotificationType.CREDIT_CARD_STATEMENT : EmailNotificationType.BANK_STATEMENT,
                    FlowDirection.UNKNOWN, EconomicClass.UNKNOWN, 0.90);
        }

        if (containsAny(combined, "available balance is", "your account balance is", "balance enquiry")
                && !containsAny(combined, "debited", "credited", "spent", "paid", "withdrawn", "charged")) {
            return new SemanticsDecision(EmailNotificationType.TRANSACTION_SUMMARY, FlowDirection.UNKNOWN, EconomicClass.UNKNOWN, 0.92);
        }

        // Refunds / Reversals / Cashback
        if (containsAny(combined, "refund", "refunded", "credit back to your")) {
            return new SemanticsDecision(EmailNotificationType.REFUND_NOTIFICATION, FlowDirection.INFLOW, EconomicClass.REFUND, 0.93);
        }
        if (containsAny(combined, "reversal", "reversed", "chargeback credited")) {
            return new SemanticsDecision(EmailNotificationType.REVERSAL_NOTIFICATION, FlowDirection.INFLOW, EconomicClass.REVERSAL, 0.92);
        }
        if (containsAny(combined, "cashback credited", "cashback of", "reward cashback")) {
            return new SemanticsDecision(EmailNotificationType.CASHBACK_NOTIFICATION, FlowDirection.INFLOW, EconomicClass.CASHBACK, 0.91);
        }

        if (containsAny(combined, "annual fee", "sms alert charges", "late payment fee", "forex markup",
                "minimum balance charge", "gst on", "service charge debited", "late fee")) {
            return new SemanticsDecision(EmailNotificationType.BANK_FEE, FlowDirection.OUTFLOW, EconomicClass.BANK_CHARGE, 0.91);
        }

        // Credit card payment settlement vs purchase
        if (containsAny(combined, "credit card payment", "card bill payment", "payment towards your credit card",
                "payment received on your credit card", "received towards your card", "cc bill")) {
            boolean bankDebitNotice = containsAny(combined, "debited from", "paid from");
            return new SemanticsDecision(
                    EmailNotificationType.CREDIT_CARD_PAYMENT,
                    bankDebitNotice ? FlowDirection.OUTFLOW : FlowDirection.INFLOW,
                    EconomicClass.CREDIT_CARD_PAYMENT,
                    0.92);
        }
        if (containsAny(combined, "credit card") && containsAny(combined, "spent", "charged", "used at",
                "transaction of", "purchase", "debited")) {
            return new SemanticsDecision(
                    EmailNotificationType.CREDIT_CARD_PURCHASE, FlowDirection.OUTFLOW, EconomicClass.EXPENSE, 0.93);
        }

        // Salary & Interest credits
        if (containsAny(combined, "credited") && containsAny(combined, "salary", "payroll", "neft salary", "stipend")) {
            return new SemanticsDecision(EmailNotificationType.SALARY_CREDIT, FlowDirection.INFLOW, EconomicClass.INCOME, 0.95);
        }
        if (containsAny(combined, "interest credited", "int.pd", "savings interest", "quarterly interest")) {
            return new SemanticsDecision(EmailNotificationType.INTEREST_CREDIT, FlowDirection.INFLOW, EconomicClass.INTEREST_RECEIVED, 0.93);
        }

        // Investments, Loans, EMI, Insurance, Bank fees, ATM
        if (containsAny(combined, "sip ", "mutual fund", "folio", "zerodha", "groww", "cams", "kfintech", "allotment of units")) {
            boolean sell = containsAny(combined, "redemption credited", "redeemed");
            return new SemanticsDecision(
                    EmailNotificationType.INVESTMENT_CONFIRMATION,
                    sell ? FlowDirection.INFLOW : FlowDirection.OUTFLOW,
                    EconomicClass.INVESTMENT,
                    0.90);
        }
        if (containsAny(combined, "emi debited", "emi deducted", "loan emi", "auto-debit emi", "nach emi")) {
            return new SemanticsDecision(EmailNotificationType.EMI_DEBIT, FlowDirection.OUTFLOW, EconomicClass.LOAN_PRINCIPAL, 0.91);
        }
        if (containsAny(combined, "loan repayment", "repayment towards loan")) {
            return new SemanticsDecision(EmailNotificationType.LOAN_REPAYMENT, FlowDirection.OUTFLOW, EconomicClass.LOAN_PRINCIPAL, 0.90);
        }
        if (containsAny(combined, "insurance premium", "policy premium", "lic premium", "term plan")) {
            return new SemanticsDecision(EmailNotificationType.INSURANCE_PREMIUM, FlowDirection.OUTFLOW, EconomicClass.EXPENSE, 0.89);
        }
        if (containsAny(combined, "withdrawn at atm", "atm withdrawal", "cash withdrawal")) {
            return new SemanticsDecision(EmailNotificationType.ATM_WITHDRAWAL, FlowDirection.OUTFLOW, EconomicClass.CASH_WITHDRAWAL, 0.92);
        }
        if (containsAny(combined, "debit card") && containsAny(combined, "spent", "used", "pos", "debited", "paid")) {
            return new SemanticsDecision(EmailNotificationType.DEBIT_CARD_PURCHASE, FlowDirection.OUTFLOW, EconomicClass.EXPENSE, 0.90);
        }

        // Rail-specific alerts (UPI / IMPS / NEFT / RTGS)
        boolean isInflow = containsAny(combined, "credited", "received", "deposited", "cr to");
        boolean isOutflow = containsAny(combined, "debited", "spent", "paid", "withdrawn", "transferred from", "dr from", "deducted");

        if (containsAny(combined, "upi", "vpa", "@ok", "@ybl", "@icici", "@hdfcbank")) {
            FlowDirection dir = isInflow && !isOutflow ? FlowDirection.INFLOW
                    : (isOutflow ? FlowDirection.OUTFLOW : FlowDirection.UNKNOWN);
            EconomicClass ec = dir == FlowDirection.INFLOW ? EconomicClass.INCOME : EconomicClass.EXPENSE;
            return new SemanticsDecision(EmailNotificationType.UPI_ALERT, dir, ec, 0.88);
        }
        if (containsAny(combined, "imps")) {
            return railDecision(EmailNotificationType.IMPS_ALERT, isInflow, isOutflow);
        }
        if (containsAny(combined, "neft")) {
            return railDecision(EmailNotificationType.NEFT_ALERT, isInflow, isOutflow);
        }
        if (containsAny(combined, "rtgs")) {
            return railDecision(EmailNotificationType.RTGS_ALERT, isInflow, isOutflow);
        }
        if (containsAny(combined, "forex", "usd", "eur", "foreign currency")) {
            return new SemanticsDecision(EmailNotificationType.FOREX_ALERT,
                    isInflow ? FlowDirection.INFLOW : FlowDirection.OUTFLOW, EconomicClass.EXPENSE, 0.84);
        }

        if (isOutflow && !isInflow) {
            return new SemanticsDecision(EmailNotificationType.DEBIT_ALERT, FlowDirection.OUTFLOW, EconomicClass.EXPENSE, 0.86);
        }
        if (isInflow && !isOutflow) {
            return new SemanticsDecision(EmailNotificationType.CREDIT_ALERT, FlowDirection.INFLOW, EconomicClass.INCOME, 0.85);
        }

        return new SemanticsDecision(EmailNotificationType.NON_FINANCIAL, FlowDirection.UNKNOWN, EconomicClass.UNKNOWN, 0.50);
    }

    private static SemanticsDecision railDecision(EmailNotificationType rail, boolean isInflow, boolean isOutflow) {
        FlowDirection dir = isInflow && !isOutflow ? FlowDirection.INFLOW
                : (isOutflow ? FlowDirection.OUTFLOW : FlowDirection.UNKNOWN);
        EconomicClass ec = dir == FlowDirection.INFLOW ? EconomicClass.EXTERNAL_TRANSFER : EconomicClass.EXTERNAL_TRANSFER;
        return new SemanticsDecision(rail, dir, ec, 0.86);
    }

    private static boolean containsAny(String haystack, String... needles) {
        for (String n : needles) {
            if (haystack.contains(n)) return true;
        }
        return false;
    }
}
