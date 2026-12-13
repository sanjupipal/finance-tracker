package com.financetracker.ai.validation;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.ExcelStatementParser;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.PdfColumnMapper;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor;
import com.financetracker.ai.ingestion.parser.PdfDigitalStatementParser;
import com.financetracker.ai.ingestion.parser.PdfOcrFallbackParser;
import com.financetracker.ai.ingestion.parser.TabularStatementMapper;
import com.financetracker.ai.ingestion.parser.TesseractOcrEngine;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmStatementRequest;
import com.financetracker.ai.ingestion.service.StatementImportService;
import com.financetracker.ai.service.DashboardService;
import com.financetracker.ai.service.TransactionService;
import com.financetracker.ai.service.assistant.FinancialAssistantService;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite:file:rag_perf_test?mode=memory&cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC",
        "app.ai.provider=none"
})
class RagAnalyticsAndPerfValidationTest {

    @Autowired private StatementImportService statementService;
    @Autowired private DashboardService dashboardService;
    @Autowired private TransactionService txService;
    @Autowired private FinancialAssistantService assistant;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void importedStatementsAlignExactlyBetweenDashboardSqlTxListAndRagAssistant() throws Exception {
        String bankCsv = """
                HDFC Bank Statement XX1122
                Opening Balance,,,,50000.00
                Date,Narration,Ref No,Debit,Credit,Balance
                02/11/2026,SALARY CREDIT ACME,NEFT1102,0.00,90000.00,140000.00
                05/11/2026,UPI/SWIGGY DINNER,UTR1105,1500.00,0.00,138500.00
                10/11/2026,ICICI CARD BILL PAYMENT,NEFT1110,12000.00,0.00,126500.00
                Closing Balance,,,,126500.00
                """;
        var staged = statementService.uploadAndStage(
                new MockMultipartFile("file", "hdfc_nov.csv", "text/csv", bankCsv.getBytes(StandardCharsets.UTF_8)),
                null, null, null, null, false, false);
        statementService.confirm(staged.statement().id(), new ConfirmStatementRequest(null, null, false, true, false));

        var dash = dashboardService.monthlySummary("2026-11");
        assertThat(dash.get("income").toString()).isEqualTo("90000.00");
        assertThat(dash.get("expense").toString()).isEqualTo("1500.00"); // ICICI CARD payment MUST NOT inflate expense!
        assertThat(dash.get("transfers").toString()).isEqualTo("12000.00");

        var sqlSum = jdbc.queryForObject(
                "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE status='CONFIRMED' AND type='EXPENSE' AND tx_date >= '2026-11-01' AND tx_date < '2026-12-01'",
                java.math.BigDecimal.class);
        assertThat(sqlSum).isEqualByComparingTo("1500.00");
        assertThat(txService.listRecent(50)).anyMatch(t -> "SWIGGY DINNER".equals(t.merchant()) || (t.merchant() != null && t.merchant().contains("SWIGGY")));

        var ans = assistant.processUserQuery("How much did I spend in November 2026 on Swiggy?", java.util.UUID.randomUUID().toString());
        assertThat(ans.answer()).contains("SWIGGY").contains("1500.00");
    }

    @Test
    void handlesTwentyThousandRowWorkbookAndTwoHundredFiftyPagePdfWithinMemoryAndTimeBounds() throws Exception {
        // 1. 20,000-row XLSX benchmark
        byte[] bigXlsx;
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var sheet = wb.createSheet("Txns");
            var hdr = sheet.createRow(0);
            hdr.createCell(0).setCellValue("Date");
            hdr.createCell(1).setCellValue("Description");
            hdr.createCell(2).setCellValue("Debit");
            hdr.createCell(3).setCellValue("Credit");
            for (int i = 0; i < 20_000; i++) {
                var r = sheet.createRow(i + 1);
                r.createCell(0).setCellValue("05/08/2026");
                r.createCell(1).setCellValue("UPI MERCHANT " + i);
                r.createCell(2).setCellValue(10.00);
            }
            wb.write(out);
            bigXlsx = out.toByteArray();
        }
        var tabMapper = new TabularStatementMapper(new BankProfileRegistry(), new TransactionSemanticsClassifier());
        long t0 = System.nanoTime();
        ParsedStatementDocument xlsxDoc = new ExcelStatementParser(tabMapper).parse(
                new ParserContext("big_20k.xlsx", StatementFormat.XLSX, bigXlsx, "s", null, "HDFC Bank", null, false, false));
        long xlsxMs = (System.nanoTime() - t0) / 1_000_000L;
        assertThat(xlsxDoc.rows()).hasSize(20_000);
        assertThat(xlsxMs).isLessThan(15_000L);

        // 2. 250-page digital PDF benchmark
        byte[] bigPdf;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            for (int p = 0; p < 250; p++) {
                PDPage page = new PDPage();
                doc.addPage(page);
                try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                    if (p == 0) {
                        SyntheticStatementCorpus.txt(cs, font, 40, 740, "Date");
                        SyntheticStatementCorpus.txt(cs, font, 140, 740, "Description");
                        SyntheticStatementCorpus.txt(cs, font, 400, 740, "Debit");
                    }
                    SyntheticStatementCorpus.txt(cs, font, 40, 700, "05/08/2026");
                    SyntheticStatementCorpus.txt(cs, font, 140, 700, "UPI STORE " + p);
                    SyntheticStatementCorpus.txt(cs, font, 400, 700, "100.00");
                }
            }
            doc.save(out);
            bigPdf = out.toByteArray();
        }
        var ext = new PdfCoordinateExtractor(250);
        var col = new PdfColumnMapper();
        var prof = new BankProfileRegistry();
        var cls = new TransactionSemanticsClassifier();
        long tp0 = System.nanoTime();
        ParsedStatementDocument pdfDoc = new PdfDigitalStatementParser(
                ext, col, prof, cls,
                new PdfOcrFallbackParser(new TesseractOcrEngine("tesseract"), ext, cls, col, 150f, "eng"),
                new com.financetracker.ai.ingestion.parser.AiStatementAssistService((com.financetracker.ai.ai.llm.AssistantLlm) null, cls))
                .parse(new ParserContext("big_250p.pdf", StatementFormat.PDF_DIGITAL, bigPdf, "s", null, "HDFC Bank", null, false, false));
        long pdfMs = (System.nanoTime() - tp0) / 1_000_000L;
        assertThat(pdfDoc.rows()).hasSize(250);
        assertThat(pdfMs).isLessThan(15_000L);
        System.out.printf("PERF: 20k XLSX=%d ms, 250p PDF=%d ms%n", xlsxMs, pdfMs);
    }

    @Test
    void ocrEngineMustRespectTimeoutAndHeavyStderrWithoutDeadlocking() throws Exception {
        // Fake CLI producing noisy stderr + sleeping beyond timeout to expose pipe deadlock/hang bugs
        Path fakeOcr = Files.createTempFile("fake-ocr-", ".sh");
        Files.writeString(fakeOcr, "#!/usr/bin/env bash\nif [[ \"$1\" == \"--version\" ]]; then echo 'tesseract 4.1.1'; exit 0; fi\npython3 -c 'import sys, time; sys.stderr.write(\"W\"*100000); sys.stderr.flush(); time.sleep(10)'\n");
        fakeOcr.toFile().setExecutable(true);
        try {
            var engine = new TesseractOcrEngine(fakeOcr.toAbsolutePath().toString());
            BufferedImage img = new BufferedImage(40, 20, BufferedImage.TYPE_BYTE_GRAY);
            long t0 = System.nanoTime();
            // Even with heavy stderr + sleep, extractText must finish safely without permanent deadlock
            String text = engine.extractText(img, "eng");
            long elapsedMs = (System.nanoTime() - t0) / 1_000_000L;
            assertThat(text).isEmpty();
            assertThat(elapsedMs).isLessThan(35_000L);
        } finally {
            Files.deleteIfExists(fakeOcr);
        }
    }
}
