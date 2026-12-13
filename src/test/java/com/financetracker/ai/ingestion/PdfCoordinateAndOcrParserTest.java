package com.financetracker.ai.ingestion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.financetracker.ai.ai.llm.AssistantLlm;
import com.financetracker.ai.exception.PdfPasswordException;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.AiStatementAssistService;
import com.financetracker.ai.ingestion.parser.OcrEngine;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.PdfColumnMapper;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor;
import com.financetracker.ai.ingestion.parser.PdfDigitalStatementParser;
import com.financetracker.ai.ingestion.parser.PdfOcrFallbackParser;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.junit.jupiter.api.Test;

class PdfCoordinateAndOcrParserTest {

    private PdfDigitalStatementParser buildPdfParser(OcrEngine ocrEngine) {
        var ext = new PdfCoordinateExtractor(250);
        var col = new PdfColumnMapper();
        var prof = new BankProfileRegistry();
        var cls = new TransactionSemanticsClassifier();
        var ocr = new PdfOcrFallbackParser(ocrEngine, ext, cls, col, 150f, "eng");
        var ai = new AiStatementAssistService(new AssistantLlm() {
            @Override public boolean isAvailable() { return false; }
            @Override public String chat(String p) { return null; }
            @Override public String chat(String s, String p) { return null; }
        }, cls);
        return new PdfDigitalStatementParser(ext, col, prof, cls, ocr, ai);
    }

    @Test
    void extractsMultiPageShiftedHeaderlessSwappedColumnsWrappedNarrationsAndSkipsFooters() throws Exception {
        byte[] pdfBytes;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);

            // Page 1: Header with Credit BEFORE Debit + Opening Balance + wrapped narration + Footer
            PDPage p1 = new PDPage();
            doc.addPage(p1);
            try (PDPageContentStream cs = new PDPageContentStream(doc, p1)) {
                textAt(cs, font, 40, 750, "AXIS BANK STATEMENT - Account No XXXXXX8812");
                textAt(cs, font, 40, 730, "Opening Balance: 25000.00");
                textAt(cs, font, 40, 700, "Date");
                textAt(cs, font, 120, 700, "Particulars");
                textAt(cs, font, 340, 700, "Credit");
                textAt(cs, font, 420, 700, "Debit");
                textAt(cs, font, 500, 700, "Balance");

                textAt(cs, font, 40, 675, "05/08/2026");
                textAt(cs, font, 120, 675, "UPI/BIGBASKET GROCERY");
                textAt(cs, font, 420, 675, "1,250.00");
                textAt(cs, font, 500, 675, "23,750.00");
                textAt(cs, font, 120, 660, "BANGALORE ORDER 99812"); // wrapped continuation line
                textAt(cs, font, 40, 60, "Page 1 of 2");
            }

            // Page 2: Missing table header row + shifted X coords, inherited bands still extract transaction
            PDPage p2 = new PDPage();
            doc.addPage(p2);
            try (PDPageContentStream cs = new PDPageContentStream(doc, p2)) {
                textAt(cs, font, 42, 700, "08/08/2026");
                textAt(cs, font, 125, 700, "NEFT BONUS PAYOUT");
                textAt(cs, font, 342, 700, "5,000.00");
                textAt(cs, font, 500, 700, "28,750.00");
                textAt(cs, font, 40, 650, "Closing Balance: 28750.00");
                textAt(cs, font, 40, 60, "Page 2 of 2");
            }
            doc.save(out);
            pdfBytes = out.toByteArray();
        }

        var parser = buildPdfParser(unavailableOcr());
        ParsedStatementDocument parsed = parser.parse(new ParserContext(
                "axis_multipage.pdf", StatementFormat.PDF_DIGITAL, pdfBytes, "sha", null, null, null, false, false));

        assertThat(parsed.metadata().getBankName()).isEqualTo("Axis Bank");
        assertThat(parsed.metadata().getPageCount()).isEqualTo(2);
        assertThat(parsed.metadata().getOpeningBalance()).isEqualByComparingTo("25000.00");
        assertThat(parsed.metadata().getClosingBalance()).isEqualByComparingTo("28750.00");
        assertThat(parsed.rows()).hasSize(2);

        assertThat(parsed.rows().get(0).getDescription()).contains("BIGBASKET").contains("BANGALORE ORDER 99812");
        assertThat(parsed.rows().get(0).getDirection()).isEqualTo("DEBIT");
        assertThat(parsed.rows().get(0).getAmount()).isEqualByComparingTo("1250.00");
        assertThat(parsed.rows().get(1).getDirection()).isEqualTo("CREDIT");
        assertThat(parsed.rows().get(1).getAmount()).isEqualByComparingTo("5000.00");
    }

    @Test
    void routesScannedImagePdfToOcrEngineAndHandlesEncryptedPdfErrors() throws Exception {
        byte[] scannedPdf;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            BufferedImage img = new BufferedImage(200, 80, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = img.createGraphics();
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, 200, 80);
            g.setColor(Color.BLACK);
            g.drawString("SCAN", 10, 40);
            g.dispose();
            var pdImg = LosslessFactory.createFromImage(doc, img);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.drawImage(pdImg, 20, 600);
            }
            doc.save(out);
            scannedPdf = out.toByteArray();
        }

        OcrEngine stubOcr = new OcrEngine() {
            @Override public boolean isAvailable() { return true; }
            @Override public String extractText(BufferedImage image, String lang) {
                return "State Bank of India\nl2/O8/2O26 UPI ZOMATO FOOD l,25O.OO DR 10000.00\n";
            }
        };
        ParsedStatementDocument ocrParsed = buildPdfParser(stubOcr).parse(new ParserContext(
                "scanned.pdf", StatementFormat.PDF_DIGITAL, scannedPdf, "sha", null, null, null, true, false));
        assertThat(ocrParsed.metadata().getFormat()).isEqualTo(StatementFormat.PDF_SCANNED);
        assertThat(ocrParsed.rows()).hasSize(1);
        assertThat(ocrParsed.rows().get(0).getExtractionMethod()).isEqualTo("PDF_OCR");
        assertThat(ocrParsed.rows().get(0).getAmount()).isEqualByComparingTo("1250.00");
        assertThat(ocrParsed.rows().get(0).getTxDate().toLocalDate().toString()).isEqualTo("2026-08-12");

        // Graceful warning when OCR binary is unavailable
        ParsedStatementDocument noOcr = buildPdfParser(unavailableOcr()).parse(new ParserContext(
                "scanned.pdf", StatementFormat.PDF_DIGITAL, scannedPdf, "sha", null, null, null, true, false));
        assertThat(noOcr.metadata().getWarnings()).anyMatch(w -> w.contains("Tesseract OCR"));

        // Wrong password vs missing password error distinction
        byte[] locked;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            doc.addPage(new PDPage());
            StandardProtectionPolicy spp = new StandardProtectionPolicy("owner9", "pass99", new AccessPermission());
            doc.protect(spp);
            doc.save(out);
            locked = out.toByteArray();
        }
        assertThatThrownBy(() -> buildPdfParser(unavailableOcr()).parse(new ParserContext(
                "locked.pdf", StatementFormat.PDF_DIGITAL, locked, "sha", "wrong", null, null, false, false)))
                .isInstanceOf(PdfPasswordException.class)
                .hasMessageContaining("Incorrect PDF password");
    }

    private static void textAt(PDPageContentStream cs, PDType1Font font, float x, float y, String txt) throws Exception {
        cs.beginText();
        cs.setFont(font, 10);
        cs.newLineAtOffset(x, y);
        cs.showText(txt);
        cs.endText();
    }

    private static OcrEngine unavailableOcr() {
        return new OcrEngine() {
            @Override public boolean isAvailable() { return false; }
            @Override public String extractText(BufferedImage image, String lang) { return ""; }
        };
    }
}
