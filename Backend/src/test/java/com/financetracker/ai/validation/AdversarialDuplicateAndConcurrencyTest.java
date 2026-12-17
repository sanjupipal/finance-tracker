package com.financetracker.ai.validation;
import com.financetracker.ai.test.support.OwnedDataTestSupport;
import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmStatementRequest;
import com.financetracker.ai.ingestion.service.StatementImportService;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import com.financetracker.ai.repository.jpa.StatementImportRepository;
import com.financetracker.ai.service.ImportService;
import com.financetracker.ai.service.NetWorthService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import org.springframework.security.concurrent.DelegatingSecurityContextExecutorService;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.jdbc.core.JdbcTemplate;
import jakarta.persistence.EntityManager;

@SpringBootTest
class AdversarialDuplicateAndConcurrencyTest extends OwnedDataTestSupport {

    @Autowired private StatementImportService statementService;
    @Autowired private ImportService importService;
    @Autowired private JpaTransactionRepository txRepo;
    @Autowired private AccountRepository accountRepo;
    @Autowired private CreditCardRepository cardRepo;
    @Autowired private FinanceEngine financeEngine;
    @Autowired private NetWorthService netWorthService;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EntityManager entityManager;
    @Autowired private StatementImportRepository statementImportRepo;

    @Test
    void overlappingStatementsReconcileWithoutFailingAndPreserveGenuineIdenticalRows() throws Exception {
        String month1 = """
                HDFC Bank Statement
                Account No: XXXXXX4092
                Opening Balance,,,,10000.00
                Date,Narration,Ref No,Debit,Credit,Balance
                01/10/2026,UPI/SWIGGY ORDER,,250.00,,9750.00
                01/10/2026,UPI/SWIGGY ORDER,,250.00,,9500.00
                05/10/2026,AMAZON PURCHASE,UTR100501,1000.00,,8500.00
                07/10/2026,AMAZON REFUND,UTR100701,,1000.00,9500.00
                Closing Balance,,,,9500.00
                """;
        var f1 = new MockMultipartFile("file", "hdfc_m1.csv", "text/csv", month1.getBytes(StandardCharsets.UTF_8));
        var d1 = statementService.uploadAndStage(f1, null, null, null, null, false, false);
        assertThat(d1.rows()).hasSize(4); // BOTH genuine 250.00 Swiggy rows kept!
        var res1 = statementService.confirm(d1.statement().id(), new ConfirmStatementRequest(null, null, false, true, false));
        assertThat(res1.importedConfirmed() + res1.importedReview())
                .as("Commit result=" + res1 + " rows=" + d1.rows().stream().map(r -> r.rowStatus() + ":" + r.duplicateClass() + ":" + r.included()).toList())
                .isEqualTo(4);

        // Refund must be linked to prior Amazon expense so FinanceEngine nets it cleanly!
        var summary = financeEngine.periodSummary(PeriodRange.forYearMonth("2026-10"), null);
        assertThat(summary.get("grossExpense")).isEqualByComparingTo("1500.00");
        assertThat(summary.get("samePeriodRefunds")).isEqualByComparingTo("1000.00");
        assertThat(summary.get("expense")).isEqualByComparingTo("500.00");

        // Renamed overlapping statement extending into 10/10 must pass reconciliation AND skip the 4 old rows!
        String overlap = """
                HDFC Bank Statement
                Account No: XXXXXX4092
                Opening Balance,,,,10000.00
                Date,Narration,Ref No,Debit,Credit,Balance
                01/10/2026,UPI/SWIGGY ORDER,,250.00,,9750.00
                01/10/2026,UPI/SWIGGY ORDER,,250.00,,9500.00
                05/10/2026,AMAZON PURCHASE,UTR100501,1000.00,,8500.00
                07/10/2026,AMAZON REFUND,UTR100701,,1000.00,9500.00
                10/10/2026,AIRTEL POSTPAID,UTR101001,600.00,,8900.00
                Closing Balance,,,,8900.00
                """;
        var f2 = new MockMultipartFile("file", "hdfc_overlap_renamed.csv", "text/csv", overlap.getBytes(StandardCharsets.UTF_8));
        var d2 = statementService.uploadAndStage(f2, null, null, null, null, false, false);
        assertThat(d2.statement().validationStatus()).isIn("PASSED", "PASSED_WITH_WARNINGS");
        assertThat(d2.rows().subList(0, 4)).allMatch(r -> "EXACT_DUPLICATE".equals(r.duplicateClass()) && !r.included());
        assertThat(d2.rows().get(4).duplicateClass()).isEqualTo("NEW");

        var res2 = statementService.confirm(d2.statement().id(), new ConfirmStatementRequest(null, null, false, true, false));
        assertThat(res2.importedConfirmed() + res2.importedReview()).isEqualTo(1);
        assertThat(res2.skippedDuplicates()).isEqualTo(4);
    }

    @Test
    void smsThenCsvCrossSourceDedupAndConcurrentConfirmSafetyAndCardNetWorth() throws Exception {
        jdbc.update("DELETE FROM credit_cards");
        jdbc.update("UPDATE credit_cards SET statement_balance = 0");
        entityManager.clear();
        // 1. Cross-source: SMS ("HDFC") followed by uploaded statement ("HDFC Bank")
        importService.importMessages("SMS", List.of(
                "INR 799.00 spent on HDFC Bank Card XX5500 at NETFLIX on 20-10-2026. Ref 77665544."));
        String hdfcCsv = """
                HDFC Bank Credit Card Statement XX5500
                Previous Balance,,,,0.00
                Total Amount Due,,,,1799.00
                Date,Description,Ref No,Amount,Dr/Cr
                20/10/2026,NETFLIX INDIA,77665544,799.00,DR
                22/10/2026,ZOMATO PRO,UTR221099,1000.00,DR
                """;
        var f = new MockMultipartFile("file", "hdfc_cc_5500.csv", "text/csv", hdfcCsv.getBytes(StandardCharsets.UTF_8));
        var staged = statementService.uploadAndStage(f, null, null, null, null, false, false);
        assertThat(staged.rows().get(0).duplicateClass()).isEqualTo("EXACT_DUPLICATE");
        assertThat(staged.statement().accountHint()).isEqualTo("5500");
        var stagedImport = statementImportRepo.findById(staged.statement().id()).orElseThrow();
        assertThat(stagedImport.getStatementCategory()).isEqualTo("CREDIT_CARD");
        assertThat(stagedImport.getTotalDue()).isEqualByComparingTo("1799.00");

        // 2. Concurrent double-confirm race: exactly 1 succeeds, 1 rejects cleanly without partial writes/500!
        var latch = new CountDownLatch(1);
        var pool = new DelegatingSecurityContextExecutorService(Executors.newFixedThreadPool(2));
        Callable<String> task = () -> {
            latch.await();
            try {
                var r = statementService.confirm(staged.statement().id(),
                        new ConfirmStatementRequest(null, null, false, false, true));
                return "OK:" + (r.importedConfirmed() + r.importedReview());
            } catch (Exception ex) {
                return "ERR:" + ex.getClass().getSimpleName();
            }
        };
        Future<String> fa = pool.submit(task);
        Future<String> fb = pool.submit(task);
        latch.countDown();
        String ra = fa.get();
        String rb = fb.get();
        pool.shutdown();
        entityManager.clear();

        assertThat(List.of(ra, rb)).containsOnlyOnce("OK:1");
        BigDecimal hdfcCardLiabilitiesFromDb = jdbc.queryForObject(
                "SELECT COALESCE(SUM(statement_balance), 0) FROM credit_cards WHERE last4 = ?",
                BigDecimal.class, "5500");
        assertThat(hdfcCardLiabilitiesFromDb).isEqualByComparingTo("1799.00");
        BigDecimal hdfcCardLiabilities = cardRepo.findAll().stream()
                .filter(card -> "5500".equals(card.getLast4()))
                .map(card -> card.getStatementBalance() == null
                        ? BigDecimal.ZERO : card.getStatementBalance())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(hdfcCardLiabilities).isEqualByComparingTo("1799.00");

        // 3. Two cards ending in same last4 across different banks must NOT collide!
        CreditCard icici9999 = new CreditCard(UUID.randomUUID().toString(), "ICICI Ruby", "ICICI Bank",
                "User", "VISA", "9999", "12/29", BigDecimal.ZERO, 10, "ACTIVE", null);
        icici9999.setStatementBalance(new BigDecimal("5000.00"));
        cardRepo.save(icici9999);
        CreditCard axis9999 = new CreditCard(UUID.randomUUID().toString(), "Axis Magnus", "Axis Bank",
                "User", "MC", "9999", "12/29", BigDecimal.ZERO, 10, "ACTIVE", null);
        axis9999.setStatementBalance(new BigDecimal("1000.00"));
        cardRepo.save(axis9999);

        String axisCsv = "Axis Bank Credit Card Statement XX9999\nPrevious Balance,,,0.00\nTotal Amount Due,,,2500.00\n"
                + "Date,Particulars,Amount,Dr/Cr\n24/10/2026,AMAZON,2500.00,DR\n";
        var axSt = statementService.uploadAndStage(
                new MockMultipartFile("file", "ax9999.csv", "text/csv", axisCsv.getBytes(StandardCharsets.UTF_8)),
                null, null, null, null, false, false);
        statementService.confirm(axSt.statement().id(), new ConfirmStatementRequest(null, null, false, false, true));
        assertThat(cardRepo.findById(icici9999.getId()).orElseThrow().getStatementBalance()).isEqualByComparingTo("5000.00");
        assertThat(cardRepo.findById(axis9999.getId()).orElseThrow().getStatementBalance()).isEqualByComparingTo("2500.00");
        assertThat(accountRepo.count()).isGreaterThan(0);
        assertThat(txRepo.count()).isGreaterThan(0);
    }
}
