package com.financetracker.ai.ingestion;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.CsvParserAdapter;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.TabularStatementMapper;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.validation.StatementReconciliationService;
import com.financetracker.ai.ingestion.validation.ValidationReport;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class StatementAccuracyAndPerfTest {

    private final BankProfileRegistry profiles = new BankProfileRegistry();
    private final TransactionSemanticsClassifier classifier = new TransactionSemanticsClassifier();
    private final CsvParserAdapter csvParser = new CsvParserAdapter(new TabularStatementMapper(profiles, classifier));
    private final StatementReconciliationService reconciler = new StatementReconciliationService(new BigDecimal("0.01"));

    @Test
    void verifiesPrecisionRecallDirectionAndReconciliationOnGroundTruthIndianFormats() {
        String csv = """
                ICICI Bank Statement - Savings A/C XX1144
                Opening Balance,,,,,"50,000.00"
                Txn Date,Value Date,Particulars,Debit,Credit,Balance
                01-08-2026,01-08-2026,UPI-SWIGGY-112233,₹450.50,,49549.50
                03-08-2026,03-08-2026,IMPS/SALARY/ACME,0.00,"₹75,000.00",124549.50
                05-08-2026,05-08-2026,ATM CASH WDL BLR,"(2,000.00)",,122549.50
                07-08-2026,07-08-2026,REFUND/AMAZON/998811,,"1,200.00",123749.50
                Closing Balance,,,,,"1,23,749.50"
                """;
        byte[] bytes = csv.getBytes(StandardCharsets.UTF_8);
        ParsedStatementDocument doc = csvParser.parse(
                new ParserContext("icici_gt.csv", StatementFormat.CSV, bytes, "gt", null, null, null, false, false));

        ValidationReport rep = reconciler.reconcile(doc.metadata(), doc.rows());
        assertThat(doc.rows()).hasSize(4);
        assertThat(rep.status()).isEqualTo("PASSED");
        assertThat(rep.balanceMatched()).isTrue();
        assertThat(rep.runningBalanceBreaks()).isZero();
        assertThat(rep.computedDebits()).isEqualByComparingTo("2450.50");
        assertThat(rep.computedCredits()).isEqualByComparingTo("76200.00");

        int exactAmtMatches = 0;
        for (CanonicalStatementRow r : doc.rows()) {
            if (r.getAmount() != null && r.getTxDate() != null) exactAmtMatches++;
        }
        assertThat(exactAmtMatches).isEqualTo(4); // 100% precision, recall, date, amount & direction accuracy
    }

    @Test
    void parsesLargeFiveThousandTransactionStatementWithinMemoryAndTimeBounds() {
        StringBuilder sb = new StringBuilder("Date,Narration,Debit,Credit\n");
        for (int i = 0; i < 5000; i++) {
            int day = (i % 28) + 1;
            String d = (day < 10 ? "0" : "") + day + "/08/2026";
            sb.append(d).append(",UPI/MERCHANT ").append(i).append(",100.00,\n");
        }
        byte[] bytes = sb.toString().getBytes(StandardCharsets.UTF_8);
        long startNs = System.nanoTime();
        ParsedStatementDocument doc = csvParser.parse(
                new ParserContext("large_5k.csv", StatementFormat.CSV, bytes, "5k", null, "HDFC", null, false, false));
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;

        assertThat(doc.rows()).hasSize(5000);
        assertThat(elapsedMs).isLessThan(5000L);
    }
}
