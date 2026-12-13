package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** Parses SWIFT MT940 customer statements (:20:, :25:, :60F:, :61:, :86:, :62F:). */
@Component
public class Mt940StatementParser implements StatementParser {

    private static final Pattern BAL_PATTERN = Pattern.compile("^([CD])(\\d{6})([A-Z]{3})([\\d,]+)$");
    private static final Pattern STMT_61 = Pattern.compile(
            "^(\\d{6})(\\d{4})?(RC|RD|C|D)[A-Z]?([\\d,]+)[A-Z0-9]{4}([^/\\r\\n]*)(?://([^\\r\\n]*))?");
    private static final DateTimeFormatter YYMMDD = DateTimeFormatter.ofPattern("yyMMdd");

    private final BankProfileRegistry profileRegistry;
    private final TransactionSemanticsClassifier classifier;

    public Mt940StatementParser(BankProfileRegistry profileRegistry, TransactionSemanticsClassifier classifier) {
        this.profileRegistry = profileRegistry;
        this.classifier = classifier;
    }

    @Override
    public boolean supports(StatementFormat format) {
        return format == StatementFormat.MT940;
    }

    @Override
    public String version() {
        return "mt940-1.0";
    }

    @Override
    public ParsedStatementDocument parse(ParserContext ctx) {
        String text = new String(ctx.bytes(), StandardCharsets.UTF_8);
        var det = profileRegistry.detect(ctx.fileName(), text, ctx.bankHint(), ctx.kindHint());
        StatementMetadata meta = new StatementMetadata();
        meta.setFileName(ctx.fileName());
        meta.setFileSha256(ctx.sha256());
        meta.setFileSize(ctx.bytes().length);
        meta.setFormat(StatementFormat.MT940);
        meta.setStatementKind(det.statementKind());
        meta.setBankName(det.bankName());
        meta.setCurrency(det.currency());
        meta.setParserVersion(version());

        List<CanonicalStatementRow> rows = new ArrayList<>();
        CanonicalStatementRow pending = null;
        StringBuilder descBuf = new StringBuilder();
        int srcLine = 0;

        for (String line : text.split("\\r?\\n")) {
            srcLine++;
            String trimmed = line.trim();
            if (trimmed.isEmpty() || "-".equals(trimmed)) continue;

            if (trimmed.startsWith(":25:")) {
                String acct = trimmed.substring(4).trim();
                if (acct.length() >= 4) meta.setAccountHint(acct.substring(acct.length() - 4));
            } else if (trimmed.startsWith(":60F:") || trimmed.startsWith(":60M:")) {
                parseBalanceTag(trimmed.substring(5), meta, true);
            } else if (trimmed.startsWith(":62F:") || trimmed.startsWith(":62M:")) {
                parseBalanceTag(trimmed.substring(5), meta, false);
            } else if (trimmed.startsWith(":61:")) {
                flushPending(pending, descBuf, rows, meta);
                pending = parseTag61(trimmed.substring(4), srcLine, meta);
                descBuf = new StringBuilder();
            } else if (trimmed.startsWith(":86:")) {
                if (pending != null) descBuf.append(trimmed.substring(4).trim());
            } else if (pending != null && !trimmed.startsWith(":")) {
                if (descBuf.length() > 0) descBuf.append(' ');
                descBuf.append(trimmed);
            }
        }
        flushPending(pending, descBuf, rows, meta);
        return new ParsedStatementDocument(meta, FileValidationService.maskSensitiveText(text), rows);
    }

    private void flushPending(
            CanonicalStatementRow pending, StringBuilder descBuf,
            List<CanonicalStatementRow> rows, StatementMetadata meta) {
        if (pending == null) return;
        String d = descBuf.toString().trim();
        if (!d.isBlank()) pending.setDescription(d);
        else if (pending.getReferenceNumber() != null) pending.setDescription(pending.getReferenceNumber());
        else pending.setDescription("MT940 Statement Entry");
        pending.setRowIndex(rows.size());
        classifier.classify(pending, meta.getStatementKind());
        rows.add(pending);
    }

    private CanonicalStatementRow parseTag61(String body, int srcLine, StatementMetadata meta) {
        Matcher m = STMT_61.matcher(body.trim());
        if (!m.find()) return null;
        LocalDate valDate;
        try {
            valDate = LocalDate.parse(m.group(1), YYMMDD);
        } catch (Exception ex) {
            return null;
        }
        String dc = m.group(3);
        boolean isCredit = "C".equals(dc) || "RD".equals(dc);
        BigDecimal amt = new BigDecimal(m.group(4).replace(',', '.')).setScale(2, RoundingMode.HALF_UP);
        if (amt.compareTo(BigDecimal.ZERO) <= 0) return null;

        CanonicalStatementRow row = new CanonicalStatementRow();
        row.setSourcePage(1);
        row.setSourceRow(srcLine);
        row.setExtractionMethod("MT940_TAG61");
        row.setRawLine(FileValidationService.maskSensitiveText(":61:" + body));
        row.setTxDate(valDate.atTime(12, 0));
        row.setTxDateIso(valDate.atTime(12, 0).format(FinancialDateParser.SQLITE_TS));
        row.setValueDate(valDate);
        row.setAmount(amt);
        row.setCurrency(meta.getCurrency());
        row.setDirection(isCredit ? "CREDIT" : "DEBIT");
        row.setDebitAmount(isCredit ? null : amt);
        row.setCreditAmount(isCredit ? amt : null);
        String ref = m.group(6) != null && !m.group(6).isBlank() ? m.group(6).trim()
                : (m.group(5) != null ? m.group(5).trim() : null);
        if (ref != null && !"NONREF".equalsIgnoreCase(ref)) row.setReferenceNumber(ref);
        row.setBankName(meta.getBankName());
        row.setAccountIdentifier(meta.getAccountHint());
        row.setConfidence(BigDecimal.valueOf(0.97));
        return row;
    }

    private static void parseBalanceTag(String body, StatementMetadata meta, boolean opening) {
        Matcher m = BAL_PATTERN.matcher(body.trim());
        if (!m.matches()) return;
        LocalDate dt = LocalDate.parse(m.group(2), YYMMDD);
        meta.setCurrency(m.group(3));
        BigDecimal bal = new BigDecimal(m.group(4).replace(',', '.')).setScale(2, RoundingMode.HALF_UP);
        if ("D".equals(m.group(1))) bal = bal.negate();
        if (opening) {
            meta.setOpeningBalance(bal);
            if (meta.getPeriodStart() == null) meta.setPeriodStart(dt);
        } else {
            meta.setClosingBalance(bal);
            if (meta.getPeriodEnd() == null) meta.setPeriodEnd(dt);
        }
    }
}
