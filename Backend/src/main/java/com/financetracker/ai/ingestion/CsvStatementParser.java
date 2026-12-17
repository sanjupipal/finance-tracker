package com.financetracker.ai.ingestion;

import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.CsvParserAdapter;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.StatementParserRegistry;
import com.financetracker.ai.ingestion.parser.TabularStatementMapper;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Legacy-compatible facade delegating CSV parsing to CsvParserAdapter + TabularStatementMapper.
 */
@Component
public class CsvStatementParser {

    private final StatementParserRegistry registry;

    public CsvStatementParser() {
        var mapper = new TabularStatementMapper(new BankProfileRegistry(), new TransactionSemanticsClassifier());
        this.registry = new StatementParserRegistry(List.of(new CsvParserAdapter(mapper)));
    }

    @Autowired
    public CsvStatementParser(StatementParserRegistry registry) {
        this.registry = registry;
    }

    public List<ParsedTransactionCandidate> parse(String csvContent, String fileName) {
        if (csvContent == null || csvContent.isBlank()) return List.of();
        byte[] bytes = csvContent.getBytes(StandardCharsets.UTF_8);
        String name = fileName != null && !fileName.isBlank() ? fileName : "statement.csv";
        ParsedStatementDocument doc = registry.parse(new ParserContext(
                name, StatementFormat.CSV, bytes, FileValidationService.sha256Hex(bytes),
                null, null, null, false, false));
        return PdfStatementParser.toCandidates(doc.rows());
    }
}
