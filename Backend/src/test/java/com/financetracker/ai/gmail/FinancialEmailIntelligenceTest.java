package com.financetracker.ai.gmail;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ingestion.email.EmailNotificationType;
import com.financetracker.ai.ingestion.email.FinancialEmailIntelligenceEngine;
import com.financetracker.ai.ingestion.model.EconomicClass;
import com.financetracker.ai.ingestion.model.FlowDirection;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

class FinancialEmailIntelligenceTest {

    private final FinancialEmailIntelligenceEngine engine =
            new FinancialEmailIntelligenceEngine(new ObjectMapper());
    private final LocalDateTime now = LocalDateTime.of(2026, 12, 10, 12, 0);

    @Test
    void disambiguatesMultipleAmountsIgnoringAvailableBalanceAndDailyLimit() {
        String body = "Available Balance: Rs. 45,000.00 | Daily Limit: Rs. 1,00,000.00 | "
                + "Transaction amount: ₹5,000.00 debited from A/c XX4123 via UPI to BigBasket Ref 123456789012.";
        var out = engine.analyze("alerts@hdfcbank.net", "HDFC Bank Alert", body, now);

        assertTrue(out.ledgerEligible());
        assertEquals(new BigDecimal("5000.00"), out.amount());
        assertEquals(FlowDirection.OUTFLOW, out.flowDirection());
        assertEquals(EconomicClass.EXPENSE, out.economicClass());
        assertTrue(out.verifiedSender());
        assertEquals("HIGH", out.confidenceTier());
    }

    @Test
    void ignoresStatementTotalAndMinDueEmailsWithoutLedgerDebit() {
        String body = "Your HDFC Credit Card Statement is generated. Statement Total: ₹30,000.00, "
                + "Minimum Due: ₹2,000.00, Remaining Due: ₹25,000.00. Pay by 25-12-2026.";
        var out = engine.analyze("alerts@hdfcbank.com", "Monthly Credit Card Statement", body, now);

        assertEquals(EmailNotificationType.CREDIT_CARD_STATEMENT, out.notificationType());
        assertFalse(out.ledgerEligible());
        assertEquals("IGNORED", out.confidenceTier());
    }

    @Test
    void separatesCreditCardPurchaseExpenseFromCardPaymentSettlement() {
        var purchase = engine.analyze("alerts@icicibank.com", "ICICI Credit Card Alert",
                "Your credit card XX9012 was charged ₹8,999.00 at Amazon on 10-12-2026.", now);
        assertEquals(EmailNotificationType.CREDIT_CARD_PURCHASE, purchase.notificationType());
        assertEquals(FlowDirection.OUTFLOW, purchase.flowDirection());
        assertEquals(EconomicClass.EXPENSE, purchase.economicClass());
        assertEquals(new BigDecimal("8999.00"), purchase.amount());

        var payment = engine.analyze("alerts@icicibank.com", "Credit Card Payment Confirmation",
                "Your credit card payment of ₹15,000.00 has been received on card XX9012.", now);
        assertEquals(EmailNotificationType.CREDIT_CARD_PAYMENT, payment.notificationType());
        assertEquals(EconomicClass.CREDIT_CARD_PAYMENT, payment.economicClass());
        assertEquals(new BigDecimal("15000.00"), payment.amount());
    }

    @Test
    void classifiesSalaryInterestRefundReversalCashbackEmiFeeCorrectly() {
        var salary = engine.analyze("alerts@hdfcbank.net", "Salary Alert",
                "Your account XX4123 has been credited with Rs. 75,000.00 towards salary.", now);
        assertEquals(FlowDirection.INFLOW, salary.flowDirection());
        assertEquals(EconomicClass.INCOME, salary.economicClass());
        assertEquals(new BigDecimal("75000.00"), salary.amount());

        var refund = engine.analyze("noreply@amazon.in", "Refund Processed",
                "Refund of ₹2,000.00 has been credited back to your card.", now);
        assertEquals(FlowDirection.INFLOW, refund.flowDirection());
        assertEquals(EconomicClass.REFUND, refund.economicClass());

        var emi = engine.analyze("alerts@sbi.co.in", "Loan EMI Debit",
                "EMI debited Rs. 12,500.00 from A/c XX1122 for Home Loan.", now);
        assertEquals(FlowDirection.OUTFLOW, emi.flowDirection());
        assertEquals(EconomicClass.LOAN_PRINCIPAL, emi.economicClass());

        var interest = engine.analyze("alerts@axisbank.com", "Interest Credit",
                "Savings interest credited Rs. 640.50 to A/c XX3344.", now);
        assertEquals(FlowDirection.INFLOW, interest.flowDirection());
        assertEquals(EconomicClass.INTEREST_RECEIVED, interest.economicClass());

        var fee = engine.analyze("alerts@kotak.com", "Bank Charge Alert",
                "Annual fee debited INR 590.00 from your credit card.", now);
        assertEquals(FlowDirection.OUTFLOW, fee.flowDirection());
        assertEquals(EconomicClass.BANK_CHARGE, fee.economicClass());
    }

    @Test
    void rejectsOtpFailedPromoAndBalanceOnlyAlerts() {
        var otp = engine.analyze("alerts@hdfcbank.net", "OTP",
                "Your one time password is 849201 for Rs. 4,500 transaction.", now);
        assertEquals(EmailNotificationType.OTP_SECURITY, otp.notificationType());
        assertFalse(otp.ledgerEligible());

        var failed = engine.analyze("alerts@sbi.co.in", "Transaction Failed",
                "Your UPI payment of INR 1,250.00 failed due to timeout.", now);
        assertEquals(EmailNotificationType.FAILED_TRANSACTION, failed.notificationType());
        assertFalse(failed.ledgerEligible());

        var promo = engine.analyze("offers@hdfcbank.net", "Exclusive Loan Offer",
                "Pre-approved personal loan upto Rs. 5,00,000! Apply now.", now);
        assertEquals(EmailNotificationType.MARKETING_EMAIL, promo.notificationType());
        assertFalse(promo.ledgerEligible());

        var bal = engine.analyze("alerts@axisbank.com", "Balance Enquiry",
                "Your available balance is ₹47,500.00 as of today.", now);
        assertEquals(EmailNotificationType.TRANSACTION_SUMMARY, bal.notificationType());
        assertFalse(bal.ledgerEligible());
    }
}
