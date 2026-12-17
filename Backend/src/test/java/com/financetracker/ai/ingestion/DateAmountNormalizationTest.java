package com.financetracker.ai.ingestion;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.ingestion.normalize.FinancialAmountParser;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class DateAmountNormalizationTest {

    private final TransactionSemanticsClassifier classifier = new TransactionSemanticsClassifier();

    @Test
    void parsesAllSupportedDateFormatsAndRejectsInvalidDates() {
        assertThat(FinancialDateParser.parseLocalDate("14/08/2026", true, null, null, false)).isEqualTo(LocalDate.of(2026, 8, 14));
        assertThat(FinancialDateParser.parseLocalDate("14-08-2026", true, null, null, false)).isEqualTo(LocalDate.of(2026, 8, 14));
        assertThat(FinancialDateParser.parseLocalDate("14.08.2026", true, null, null, false)).isEqualTo(LocalDate.of(2026, 8, 14));
        assertThat(FinancialDateParser.parseLocalDate("08/14/2026", false, null, null, false)).isEqualTo(LocalDate.of(2026, 8, 14));
        assertThat(FinancialDateParser.parseLocalDate("2026-08-14", true, null, null, false)).isEqualTo(LocalDate.of(2026, 8, 14));
        assertThat(FinancialDateParser.parseLocalDate("05-Aug-2026", true, null, null, false)).isEqualTo(LocalDate.of(2026, 8, 5));
        assertThat(FinancialDateParser.parseLocalDate("Aug 05, 2026", false, null, null, false)).isEqualTo(LocalDate.of(2026, 8, 5));

        // Yearless Dec -> Jan boundary crossing
        LocalDate start = LocalDate.of(2025, 12, 15);
        LocalDate end = LocalDate.of(2026, 1, 14);
        assertThat(FinancialDateParser.parseLocalDate("20 Dec", true, start, end, false)).isEqualTo(LocalDate.of(2025, 12, 20));
        assertThat(FinancialDateParser.parseLocalDate("05 Jan", true, start, end, false)).isEqualTo(LocalDate.of(2026, 1, 5));

        // Leap year valid vs invalid Feb 29 2025
        assertThat(FinancialDateParser.parseLocalDate("29/02/2024", true, null, null, false)).isEqualTo(LocalDate.of(2024, 2, 29));
        assertThat(FinancialDateParser.parseLocalDate("29/02/2025", true, null, null, false)).isNull();
        assertThat(FinancialDateParser.parseLocalDate("32/13/2026", true, null, null, false)).isNull();

        // Column voting detects dayFirst vs monthFirst automatically
        assertThat(FinancialDateParser.inferDayFirst(List.of("01/08/2026", "18/08/2026", "25/08/2026"), false)).isTrue();
        assertThat(FinancialDateParser.inferDayFirst(List.of("08/01/2026", "08/18/2026", "08/25/2026"), true)).isFalse();

        // OCR character repair (O -> 0, l -> 1)
        assertThat(FinancialDateParser.parseLocalDate("l2/O8/2O26", true, null, null, true)).isEqualTo(LocalDate.of(2026, 8, 12));
    }

    @Test
    void parsesIndianWesternEuropeanCurrenciesSignsAndOcrAmounts() {
        assertThat(FinancialAmountParser.parse("1,000.00", "INR", false).absAmount()).isEqualByComparingTo("1000.00");
        assertThat(FinancialAmountParser.parse("1,00,000.00", "INR", false).absAmount()).isEqualByComparingTo("100000.00");
        assertThat(FinancialAmountParser.parse("10,00,000.50", "INR", false).absAmount()).isEqualByComparingTo("1000000.50");
        assertThat(FinancialAmountParser.parse("1000", "INR", false).absAmount()).isEqualByComparingTo("1000.00");
        assertThat(FinancialAmountParser.parse("1000.5", "INR", false).absAmount()).isEqualByComparingTo("1000.50");

        var rupees = FinancialAmountParser.parse("₹1,250.00", "USD", false);
        assertThat(rupees.absAmount()).isEqualByComparingTo("1250.00");
        assertThat(rupees.currency()).isEqualTo("INR");

        var usdParens = FinancialAmountParser.parse("($750.25)", "INR", false);
        assertThat(usdParens.currency()).isEqualTo("USD");
        assertThat(usdParens.directionOverride()).isEqualTo("DEBIT");
        assertThat(usdParens.absAmount()).isEqualByComparingTo("750.25");

        var eurComma = FinancialAmountParser.parse("EUR 1.234,56 CR", "INR", false);
        assertThat(eurComma.currency()).isEqualTo("EUR");
        assertThat(eurComma.directionOverride()).isEqualTo("CREDIT");
        assertThat(eurComma.absAmount()).isEqualByComparingTo("1234.56");

        var drPrefix = FinancialAmountParser.parse("DR 450.00", "INR", false);
        assertThat(drPrefix.directionOverride()).isEqualTo("DEBIT");
        assertThat(drPrefix.absAmount()).isEqualByComparingTo("450.00");

        var ocrAmt = FinancialAmountParser.parse("l,25O.OO", "INR", true);
        assertThat(ocrAmt.valid()).isTrue();
        assertThat(ocrAmt.absAmount()).isEqualByComparingTo("1250.00");

        assertThat(FinancialAmountParser.parse("not-an-amount", "INR", false).valid()).isFalse();
    }

    @Test
    void classifiesBankingChannelsCardBillPaymentsFailedTxnsAndSanitizesFormulas() {
        CanonicalStatementRow ccPay = new CanonicalStatementRow();
        ccPay.setDescription("NEFT-HDFC CREDIT CARD BILL PAYMENT-99887766");
        ccPay.setDirection("DEBIT");
        ccPay.setAmount(new BigDecimal("15000.00"));
        classifier.classify(ccPay, StatementKind.BANK);
        assertThat(ccPay.getTxType()).isEqualTo("TRANSFER");
        assertThat(ccPay.getSubtype()).isEqualTo("CC_PAYMENT");

        CanonicalStatementRow failedUpi = new CanonicalStatementRow();
        failedUpi.setDescription("UPI/422719001122/FAILED DUE TO INSUFFICIENT BALANCE");
        failedUpi.setDirection("DEBIT");
        failedUpi.setAmount(new BigDecimal("500.00"));
        classifier.classify(failedUpi, StatementKind.BANK);
        assertThat(failedUpi.isIncluded()).isFalse();
        assertThat(failedUpi.getValidationStatus()).isEqualTo("FAILED_ATTEMPT");
        assertThat(failedUpi.getUpiTransactionId()).isEqualTo("422719001122");

        CanonicalStatementRow formula = new CanonicalStatementRow();
        formula.setDescription("=CMD|'/C calc'!A0 <script>alert(1)</script>");
        formula.setDirection("DEBIT");
        formula.setAmount(new BigDecimal("10.00"));
        classifier.classify(formula, StatementKind.BANK);
        assertThat(formula.getDescription()).doesNotStartWith("=");
        assertThat(formula.getDescription()).doesNotContain("<script>");
    }
}
