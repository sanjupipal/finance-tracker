package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import com.financetracker.ai.rules.ParsedDraft;
import com.financetracker.ai.rules.RuleEngine;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/** Adapter parsing SMS/email text dumps (.txt, .eml) into staged canonical statement rows. */
@Component
public class TextStatementParser implements StatementParser {

    private static final String VERSION = "text-2.0.0";
    private final RuleEngine ruleEngine;
    private final BankProfileRegistry profileRegistry;
    private final TransactionSemanticsClassifier classifier;

    public TextStatementParser(
            RuleEngine ruleEngine,
            BankProfileRegistry profileRegistry,
            TransactionSemanticsClassifier classifier) {
        this.ruleEngine = ruleEngine;
        this.profileRegistry = profileRegistry;
        this.classifier = classifier;
    }

    @Override
    public boolean supports(StatementFormat format) {
        return format == StatementFormat.TEXT;
    }

    @Override
    public String version() {
        return VERSION;
    }

    @Override
    public ParsedStatementDocument parse(ParserContext ctx) {
        String raw = CsvParserAdapter.decodeWithBom(ctx.bytes()).replace("\r\n", "\n");
        String masked = FileValidationService.maskSensitiveText(raw);
        var det = profileRegistry.detect(ctx.fileName(), masked, ctx.bankHint(), ctx.kindHint());

        StatementMetadata meta = new StatementMetadata();
        meta.setFileName(ctx.fileName());
        meta.setFileSha256(ctx.sha256());
        meta.setFileSize(ctx.bytes().length);
        meta.setFormat(StatementFormat.TEXT);
        meta.setStatementKind(det.statementKind());
        meta.setBankName(det.bankName());
        meta.setAccountHint(det.accountHint());
        meta.setCardLast4(det.cardLast4());
        meta.setCurrency(det.currency());
        meta.setParserVersion(VERSION);

        List<CanonicalStatementRow> rows = new ArrayList<>();
        String[] lines = raw.split("\n");
        for (int i = 0; i < lines.length && rows.size() < 20_000; i++) {
            String line = lines[i].trim();
            if (line.isBlank() || ruleEngine.shouldIgnore(line)) continue;
            ParsedDraft draft = ruleEngine.parse(line).orElse(null);
            if (draft == null || draft.amount() == null || draft.amount().compareTo(BigDecimal.ZERO) <= 0) continue;

            CanonicalStatementRow row = new CanonicalStatementRow();
            row.setRowIndex(rows.size());
            row.setSourcePage(1);
            row.setSourceRow(i + 1);
            row.setExtractionMethod("TEXT_RULES");
            row.setRawLine(FileValidationService.maskSensitiveText(line));
            row.setTxDate(draft.txDate());
            row.setTxDateIso(draft.txDate() != null ? draft.txDate().format(FinancialDateParser.SQLITE_TS) : null);
            row.setDescription(line);
            row.setMerchant(draft.merchant());
            row.setReferenceNumber(draft.referenceId());
            row.setAmount(draft.amount());
            row.setCurrency(det.currency());
            String dir = "INCOME".equalsIgnoreCase(draft.type()) || "REFUND".equalsIgnoreCase(draft.type()) ? "CREDIT" : "DEBIT";
            row.setDirection(dir);
            if ("CREDIT".equals(dir)) row.setCreditAmount(draft.amount());
            else row.setDebitAmount(draft.amount());
            row.setBankName(det.bankName());
            row.setAccountIdentifier(det.accountHint());
            row.setCardIdentifier(det.cardLast4());
            row.setAccountType(det.statementKind().name());
            row.setConfidence(draft.txDate() != null ? BigDecimal.valueOf(0.88) : BigDecimal.valueOf(0.75));
            if (draft.txDate() == null) {
                row.setValidationStatus("NEEDS_REVIEW");
                row.setValidationNotes("Text line had no explicit date; please enter transaction date.");
            }
            classifier.classify(row, det.statementKind());
            rows.add(row);
        }
        return new ParsedStatementDocument(meta, masked, rows);
    }
}
