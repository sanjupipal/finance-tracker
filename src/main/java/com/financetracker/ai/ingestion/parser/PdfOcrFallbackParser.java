package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialAmountParser;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.awt.image.BufferedImage;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Rasterizes scanned PDF pages and parses OCR output with OCR digit/date repair rules,
 * marking recovered records as PDF_OCR for review without silently discarding unreadable scans.
 */
@Component
public class PdfOcrFallbackParser {

    private static final Pattern OCR_LINE = Pattern.compile(
            "(?i)^\\s*(\\S{5,14}(?:\\s+[A-Za-z]{3}\\s+\\S{2,4})?)\\s+(.+?)\\s+([₹$€£()+-]*[0-9OlIS][0-9OlIS,.]*(?:\\.[0-9OlIS]{1,2})?[()]?)(?:\\s+(CR|DR))?(?:\\s+([₹$€£()+-]*[0-9OlIS][0-9OlIS,.]*(?:\\.[0-9OlIS]{1,2})?[()]?))?\\s*$");

    private final OcrEngine ocrEngine;
    private final PdfCoordinateExtractor pdfExtractor;
    private final TransactionSemanticsClassifier classifier;
    private final PdfColumnMapper columnMapper;
    private final float dpi;
    private final String language;

    public PdfOcrFallbackParser(
            OcrEngine ocrEngine,
            PdfCoordinateExtractor pdfExtractor,
            TransactionSemanticsClassifier classifier,
            PdfColumnMapper columnMapper,
            @Value("${app.statement.ocr.dpi:250}") float dpi,
            @Value("${app.statement.ocr.language:eng}") String language) {
        this.ocrEngine = ocrEngine;
        this.pdfExtractor = pdfExtractor;
        this.classifier = classifier;
        this.columnMapper = columnMapper;
        this.dpi = dpi;
        this.language = language;
    }

    public List<CanonicalStatementRow> parseScannedPages(
            byte[] pdfBytes,
            String password,
            List<Integer> scannedPages,
            StatementMetadata meta,
            boolean dayFirst,
            StringBuilder ocrTextSink) {
        if (scannedPages == null || scannedPages.isEmpty()) return List.of();
        if (!ocrEngine.isAvailable()) {
            meta.getWarnings().add("Pages " + scannedPages + " appear scanned/image-based, but Tesseract OCR is not available.");
            return List.of();
        }

        List<CanonicalStatementRow> recovered = new ArrayList<>();
        try (PDDocument doc = pdfExtractor.loadDocument(pdfBytes, password)) {
            PDFRenderer renderer = new PDFRenderer(doc);
            for (int pageNum : scannedPages) {
                BufferedImage image = renderer.renderImageWithDPI(pageNum - 1, dpi, ImageType.RGB);
                String text = ocrEngine.extractText(image, language);
                if (text == null || text.isBlank()) {
                    meta.getWarnings().add("OCR produced no legible text for page " + pageNum + ".");
                    continue;
                }
                if (ocrTextSink != null) {
                    ocrTextSink.append('\n').append(text);
                }
                recovered.addAll(parseOcrTextBlock(text, pageNum, meta, dayFirst));
            }
        } catch (Exception ex) {
            meta.getWarnings().add("OCR fallback encountered an error: " + ex.getMessage());
        }
        return recovered;
    }

    public List<CanonicalStatementRow> parseOcrTextBlock(
            String text, int pageNum, StatementMetadata meta, boolean dayFirst) {
        List<CanonicalStatementRow> out = new ArrayList<>();
        String[] lines = text.replace("\r\n", "\n").split("\n");
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isBlank() || columnMapper.captureStatementSummary(line, meta) || columnMapper.isFooterOrBoilerplate(line)) {
                continue;
            }
            Matcher m = OCR_LINE.matcher(line);
            if (!m.matches()) {
                if (!out.isEmpty() && !classifier.isSummaryOrNoiseRow(line) && !FinancialDateParser.startsWithDateToken(line)) {
                    CanonicalStatementRow prev = out.get(out.size() - 1);
                    prev.setDescription((prev.getDescription() + " " + line).trim());
                    classifier.classify(prev, meta.getStatementKind());
                }
                continue;
            }
            String dateTok = m.group(1);
            String desc = m.group(2).trim();
            if (classifier.isSummaryOrNoiseRow(desc)) continue;

            LocalDateTime dt = FinancialDateParser.parseDateTime(
                    dateTok, dayFirst, meta.getPeriodStart(), meta.getPeriodEnd(), true);
            String amtRaw = m.group(4) != null ? m.group(3) + " " + m.group(4) : m.group(3);
            var parsedAmt = FinancialAmountParser.parse(amtRaw, meta.getCurrency(), true);
            if (!parsedAmt.valid()) continue;

            CanonicalStatementRow row = new CanonicalStatementRow();
            row.setSourcePage(pageNum);
            row.setSourceRow(i + 1);
            row.setExtractionMethod("PDF_OCR");
            row.setRawLine(FileValidationService.maskSensitiveText(line));
            row.setTxDate(dt);
            row.setTxDateIso(dt != null ? dt.format(FinancialDateParser.SQLITE_TS) : null);
            row.setDescription(desc);
            row.setAmount(parsedAmt.absAmount());
            row.setCurrency(parsedAmt.currency());
            row.setBankName(meta.getBankName());
            row.setAccountIdentifier(meta.getAccountHint());
            row.setCardIdentifier(meta.getCardLast4());
            row.setAccountType(meta.getStatementKind().name());

            String dir = parsedAmt.directionOverride() != null ? parsedAmt.directionOverride() : "DEBIT";
            row.setDirection(dir);
            if ("CREDIT".equals(dir)) row.setCreditAmount(parsedAmt.absAmount());
            else row.setDebitAmount(parsedAmt.absAmount());

            if (m.group(5) != null) {
                var bal = FinancialAmountParser.parse(m.group(5), meta.getCurrency(), true);
                if (bal.valid()) row.setRunningBalance(bal.signedAmount());
            }

            row.setConfidence(BigDecimal.valueOf(0.72));
            row.setValidationStatus(dt == null ? "NEEDS_REVIEW" : "NEEDS_REVIEW");
            row.setValidationNotes(dt == null ? "OCR could not reliably parse date; verify before import." : "Extracted via OCR; review recommended.");
            classifier.classify(row, meta.getStatementKind());
            out.add(row);
        }
        return out;
    }
}
