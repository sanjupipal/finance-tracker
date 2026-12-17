package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialAmountParser;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** Parses Open Financial Exchange (.ofx / .qfx) SGML and XML bank/credit-card statements. */
@Component
public class OfxQfxStatementParser implements StatementParser {

    private static final Pattern STMTTRN_BLOCK = Pattern.compile("(?is)<STMTTRN>(.*?)</STMTTRN>");
    private final BankProfileRegistry profileRegistry;
    private final TransactionSemanticsClassifier classifier;

    public OfxQfxStatementParser(BankProfileRegistry profileRegistry, TransactionSemanticsClassifier classifier) {
        this.profileRegistry = profileRegistry;
        this.classifier = classifier;
    }

    @Override
    public boolean supports(StatementFormat format) {
        return format == StatementFormat.OFX || format == StatementFormat.QFX;
    }

    @Override
    public String version() {
        return "ofx-1.0";
    }

    @Override
    public ParsedStatementDocument parse(ParserContext ctx) {
        String text = new String(ctx.bytes(), StandardCharsets.UTF_8);
        boolean isCard = text.toUpperCase(Locale.ROOT).contains("<CCACCTFROM>")
                || text.toUpperCase(Locale.ROOT).contains("<CREDITCARDMSGSRSV1>");
        var det = profileRegistry.detect(ctx.fileName(), text, ctx.bankHint(),
                isCard ? "CREDIT_CARD" : ctx.kindHint());

        StatementMetadata meta = new StatementMetadata();
        meta.setFileName(ctx.fileName());
        meta.setFileSha256(ctx.sha256());
        meta.setFileSize(ctx.bytes().length);
        meta.setFormat(ctx.format());
        meta.setStatementKind(isCard ? StatementKind.CREDIT_CARD : det.statementKind());
        meta.setBankName(firstNonBlank(extractTag(text, "ORG"), det.bankName()));
        String acctId = extractTag(text, "ACCTID");
        if (acctId != null && acctId.length() >= 4) {
            String last4 = acctId.substring(acctId.length() - 4);
            meta.setAccountHint(last4);
            if (isCard) meta.setCardLast4(last4);
        } else {
            meta.setAccountHint(det.accountHint());
        }
        meta.setCurrency(firstNonBlank(extractTag(text, "CURDEF"), det.currency()));
        meta.setPeriodStart(FinancialDateParser.parseLocalDate(extractTag(text, "DTSTART"), false, null, null, false));
        meta.setPeriodEnd(FinancialDateParser.parseLocalDate(extractTag(text, "DTEND"), false, null, null, false));
        var bal = FinancialAmountParser.parse(extractTag(text, "BALAMT"), meta.getCurrency(), false);
        if (bal.valid()) {
            if (isCard) meta.setTotalAmountDue(bal.signedAmount().abs());
            else meta.setClosingBalance(bal.signedAmount());
        }
        meta.setParserVersion(version());

        List<CanonicalStatementRow> rows = new ArrayList<>();
        String normalizedSgml = text.replaceAll("(?i)<([A-Z0-9.]+)>([^<\\r\\n]+)", "<$1>$2</$1>");
        Matcher m = STMTTRN_BLOCK.matcher(normalizedSgml);
        int idx = 0;
        while (m.find() && idx < 20_000) {
            String block = m.group(1);
            String amtRaw = extractTag(block, "TRNAMT");
            var amt = FinancialAmountParser.parse(amtRaw, meta.getCurrency(), false);
            if (!amt.valid() || amt.absAmount().compareTo(BigDecimal.ZERO) == 0) continue;

            boolean isCredit = amt.signedAmount().compareTo(BigDecimal.ZERO) > 0;
            LocalDateTime dt = FinancialDateParser.parseDateTime(
                    extractTag(block, "DTPOSTED"), false, meta.getPeriodStart(), meta.getPeriodEnd(), false);
            String name = extractTag(block, "NAME");
            String memo = extractTag(block, "MEMO");
            String desc = ((name != null ? name : "") + " " + (memo != null ? memo : "")).trim();
            if (desc.isBlank()) desc = firstNonBlank(extractTag(block, "TRNTYPE"), "OFX_TX");

            CanonicalStatementRow row = new CanonicalStatementRow();
            row.setRowIndex(idx);
            row.setSourcePage(1);
            row.setSourceRow(++idx);
            row.setExtractionMethod("OFX_TAG");
            row.setRawLine(block.replaceAll("\\s+", " ").trim());
            row.setTxDate(dt);
            row.setTxDateIso(dt != null ? dt.format(FinancialDateParser.SQLITE_TS) : null);
            row.setDescription(desc);
            row.setMerchant(name != null ? name.toUpperCase(Locale.ROOT) : null);
            row.setReferenceNumber(extractTag(block, "FITID"));
            row.setChequeNumber(extractTag(block, "CHECKNUM"));
            row.setAmount(amt.absAmount().setScale(2, RoundingMode.HALF_UP));
            row.setDirection(isCredit ? "CREDIT" : "DEBIT");
            row.setDebitAmount(isCredit ? null : row.getAmount());
            row.setCreditAmount(isCredit ? row.getAmount() : null);
            row.setCurrency(meta.getCurrency());
            row.setBankName(meta.getBankName());
            row.setAccountIdentifier(meta.getAccountHint());
            row.setAccountType(isCard ? "CREDIT_CARD" : "BANK");
            row.setCardIdentifier(meta.getCardLast4());
            row.setConfidence(BigDecimal.valueOf(0.98));
            classifier.classify(row, meta.getStatementKind());
            rows.add(row);
        }
        return new ParsedStatementDocument(meta, FileValidationService.maskSensitiveText(text), rows);
    }

    private static String extractTag(String block, String tag) {
        Matcher m = Pattern.compile("(?i)<" + tag + ">\\s*([^<\\r\\n]+)").matcher(block);
        return m.find() ? m.group(1).trim() : null;
    }

    private static String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a : b;
    }
}
