package com.financetracker.ai.validation;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.AiStatementAssistService;
import com.financetracker.ai.ingestion.parser.Camt053StatementParser;
import com.financetracker.ai.ingestion.parser.CsvParserAdapter;
import com.financetracker.ai.ingestion.parser.ExcelStatementParser;
import com.financetracker.ai.ingestion.parser.Mt940StatementParser;
import com.financetracker.ai.ingestion.parser.OcrEngine;
import com.financetracker.ai.ingestion.parser.OfxQfxStatementParser;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.PdfColumnMapper;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor;
import com.financetracker.ai.ingestion.parser.PdfDigitalStatementParser;
import com.financetracker.ai.ingestion.parser.PdfOcrFallbackParser;
import com.financetracker.ai.ingestion.parser.StatementParserRegistry;
import com.financetracker.ai.ingestion.parser.TabularStatementMapper;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import com.financetracker.ai.ingestion.validation.StatementReconciliationService;
import com.financetracker.ai.validation.SyntheticStatementCorpus.GroundTruthTx;
import com.financetracker.ai.validation.SyntheticStatementCorpus.StatementFixture;
import java.awt.image.BufferedImage;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

/** Measures extraction precision/recall, date, amount, direction, type, and reconciliation accuracy across the corpus. */
class FinancialAccuracyBenchmarkTest {

    @Test
    void evaluateFullCorpusAccuracyAndPrintBreakdown() throws Exception {
        AtomicReference<String> nextOcrText = new AtomicReference<>("");
        OcrEngine ocrStub = new OcrEngine() {
            @Override public boolean isAvailable() { return true; }
            @Override public String extractText(BufferedImage image, String lang) { return nextOcrText.get(); }
        };

        var validator = new FileValidationService(15_728_640L);
        var profiles = new BankProfileRegistry();
        var classifier = new TransactionSemanticsClassifier();
        var tabMapper = new TabularStatementMapper(profiles, classifier);
        var ext = new PdfCoordinateExtractor(250);
        var col = new PdfColumnMapper();
        var ocrParser = new PdfOcrFallbackParser(ocrStub, ext, classifier, col, 150f, "eng");
        var aiStub = new AiStatementAssistService((com.financetracker.ai.ai.llm.AssistantLlm) null, classifier);
        var registry = new StatementParserRegistry(List.of(
                new CsvParserAdapter(tabMapper),
                new ExcelStatementParser(tabMapper),
                new OfxQfxStatementParser(profiles, classifier),
                new Mt940StatementParser(profiles, classifier),
                new Camt053StatementParser(profiles, classifier),
                new PdfDigitalStatementParser(ext, col, profiles, classifier, ocrParser, aiStub)
        ));
        var reconciler = new StatementReconciliationService(new BigDecimal("0.01"));

        List<StatementFixture> all = new ArrayList<>();
        all.addAll(SyntheticStatementCorpus.bankFixtures());
        all.addAll(SyntheticCardCorpus.cardFixtures());

        int totalGt = 0, totalExtracted = 0, tp = 0;
        int dateOk = 0, amtOk = 0, dirOk = 0, typeOk = 0, refTotal = 0, refOk = 0, reconOk = 0;

        StringBuilder report = new StringBuilder("\n=== BENCHMARK REPORT ===\n");
        for (StatementFixture fx : all) {
            nextOcrText.set(fx.scannedOcrFixture() ? fx.simulatedOcrText() : "");
            var valid = validator.validate(fx.fileName(), fx.bytes());
            ParsedStatementDocument doc = registry.parse(new ParserContext(
                    valid.safeFileName(), valid.format(), valid.bytes(), valid.sha256(),
                    null, null, null, fx.scannedOcrFixture(), false));
            var rep = reconciler.reconcile(doc.metadata(), doc.rows());

            boolean bankMatch = fx.expectedBank().equals(doc.metadata().getBankName());
            boolean kindMatch = fx.expectedKind() == doc.metadata().getStatementKind();
            boolean rPass = "PASSED".equals(rep.status()) || "PASSED_WITH_WARNINGS".equals(rep.status())
                    || (fx.scannedOcrFixture() && "NEEDS_REVIEW".equals(rep.status()) && rep.balanceMatched())
                    || (!rep.balanceCheckApplicable() && rep.invalidRows() == 0);
            if (rPass) reconOk++;

            int gtCount = fx.groundTruth().size();
            int extCount = doc.rows().size();
            totalGt += gtCount;
            totalExtracted += extCount;

            int matchedHere = 0;
            for (int i = 0; i < Math.min(gtCount, extCount); i++) {
                GroundTruthTx gt = fx.groundTruth().get(i);
                CanonicalStatementRow row = doc.rows().get(i);
                matchedHere++;
                if (row.getTxDate() != null && gt.date().equals(row.getTxDate().toLocalDate())) dateOk++;
                if (row.getAmount() != null && gt.amount().compareTo(row.getAmount()) == 0) amtOk++;
                if (gt.direction().equals(row.getDirection())) dirOk++;
                if (gt.expectedType().equals(row.getTxType())) typeOk++;
                if (gt.expectedRef() != null) {
                    refTotal++;
                    if (gt.expectedRef().equals(row.getReferenceNumber()) || gt.expectedRef().equals(row.getUtrNumber())) {
                        refOk++;
                    } else {
                        report.append("  REF_MISS ").append(fx.id()).append(" expected=").append(gt.expectedRef())
                                .append(" got=").append(row.getReferenceNumber()).append('/').append(row.getUtrNumber()).append('\n');
                    }
                }
            }
            tp += matchedHere;
            report.append(String.format("%-18s BankMatch=%-5s KindMatch=%-5s Rows=%d/%d Recon=%s(%s)%n",
                    fx.id(), bankMatch, kindMatch, extCount, gtCount, rep.status(), rPass));
        }

        report.append(String.format("TOTAL GT=%d EXT=%d TP=%d DateOk=%d/%d AmtOk=%d/%d DirOk=%d/%d TypeOk=%d/%d RefOk=%d/%d ReconOk=%d/%d%n",
                totalGt, totalExtracted, tp, dateOk, totalGt, amtOk, totalGt, dirOk, totalGt, typeOk, totalGt, refOk, refTotal, reconOk, all.size()));
        System.out.println(report);

        assertThat(tp).as("Recall rows: " + report).isEqualTo(totalGt);
        assertThat(dateOk).as("Date accuracy: " + report).isEqualTo(totalGt);
        assertThat(amtOk).as("Amount accuracy: " + report).isEqualTo(totalGt);
        assertThat(dirOk).as("Direction accuracy: " + report).isEqualTo(totalGt);
        assertThat(typeOk).as("Classification type accuracy: " + report).isEqualTo(totalGt);
        assertThat(refOk).as("Reference accuracy: " + report).isEqualTo(refTotal);
        assertThat(reconOk).as("Reconciliation accuracy: " + report).isEqualTo(all.size());
        assertThat(report.toString()).doesNotContain("BankMatch=false").doesNotContain("KindMatch=false");
    }
}
