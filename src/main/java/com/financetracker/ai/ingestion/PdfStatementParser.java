package com.financetracker.ai.ingestion;

import com.financetracker.ai.ai.llm.AssistantLlm;
import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.AiStatementAssistService;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.PdfColumnMapper;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor;
import com.financetracker.ai.ingestion.parser.PdfDigitalStatementParser;
import com.financetracker.ai.ingestion.parser.PdfOcrFallbackParser;
import com.financetracker.ai.ingestion.parser.StatementParserRegistry;
import com.financetracker.ai.ingestion.parser.TesseractOcrEngine;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Legacy-compatible facade delegating PDF extraction to the modular coordinate/OCR engine.
 */
@Component
public class PdfStatementParser {

    public record PdfParseOutput(String extractedText, List<ParsedTransactionCandidate> transactions) {}

    private final StatementParserRegistry registry;
    private final FileValidationService validationService;

    public PdfStatementParser() {
        var ext = new PdfCoordinateExtractor(250);
        var col = new PdfColumnMapper();
        var prof = new BankProfileRegistry();
        var cls = new TransactionSemanticsClassifier();
        var ocr = new PdfOcrFallbackParser(new TesseractOcrEngine("tesseract"), ext, cls, col, 250f, "eng");
        var ai = new AiStatementAssistService(new NoopLlm(), cls);
        this.registry = new StatementParserRegistry(List.of(
                new PdfDigitalStatementParser(ext, col, prof, cls, ocr, ai)));
        this.validationService = new FileValidationService(15_728_640L);
    }

    @Autowired
    public PdfStatementParser(StatementParserRegistry registry, FileValidationService validationService) {
        this.registry = registry;
        this.validationService = validationService;
    }

    public PdfParseOutput parse(byte[] pdfBytes, String password, String fileName) {
        var validated = validationService.validate(fileName != null ? fileName : "statement.pdf", pdfBytes);
        if (validated.format() != StatementFormat.PDF_DIGITAL && validated.format() != StatementFormat.PDF_SCANNED) {
            throw new IllegalArgumentException("Invalid PDF file signature");
        }
        ParsedStatementDocument doc = registry.parse(new ParserContext(
                validated.safeFileName(), validated.format(), pdfBytes, validated.sha256(),
                password, null, null, true, false));
        return new PdfParseOutput(doc.sanitizedText(), toCandidates(doc.rows()));
    }

    static List<ParsedTransactionCandidate> toCandidates(List<CanonicalStatementRow> rows) {
        return rows.stream().map(r -> new ParsedTransactionCandidate(
                r.getTxDate(),
                r.getTxDate() != null ? "EXACT" : "NONE",
                r.getAmount(),
                r.getCurrency(),
                r.getTxType(),
                r.getSubtype(),
                r.getMerchant() != null && !r.getMerchant().isBlank() ? r.getMerchant() : r.getDescription(),
                r.getPaymentChannel(),
                r.getReferenceNumber() != null && !r.getReferenceNumber().isBlank()
                        ? r.getReferenceNumber() : r.getUtrNumber(),
                r.getAccountIdentifier(),
                r.getBankName(),
                r.getAccountType(),
                r.getConfidence(),
                r.getRawLine() != null ? r.getRawLine() : r.getDescription(),
                r.getDescription()
        )).toList();
    }

    private static final class NoopLlm implements AssistantLlm {
        @Override public boolean isAvailable() { return false; }
        @Override public String chat(String p) { return null; }
        @Override public String chat(String s, String p) { return null; }
    }
}
