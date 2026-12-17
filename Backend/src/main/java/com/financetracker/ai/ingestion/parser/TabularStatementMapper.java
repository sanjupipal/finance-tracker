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
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Maps heterogeneous 2D bank/card tables (CSV, XLS, XLSX) into canonical rows by locating
 * actual column header rows past bank letterheads and matching exact column roles.
 */
@Component
public class TabularStatementMapper {

    private static final List<String> DATE_ALIASES = List.of(
            "txn date", "transaction date", "trans date", "tran date", "date", "tx_date", "posted date");
    private static final List<String> VALUE_DATE_ALIASES = List.of("value date", "val date", "post date", "posting date");
    private static final List<String> DESC_ALIASES = List.of(
            "narration", "description", "particulars", "transaction details", "details", "remarks", "memo", "payee");
    private static final List<String> DEBIT_ALIASES = List.of(
            "debit", "debits", "debit amount", "withdrawal", "withdrawals", "withdrawal amt", "withdrawal (dr)", "outflow", "dr amt", "debit(inr)");
    private static final List<String> CREDIT_ALIASES = List.of(
            "credit", "credits", "credit amount", "deposit", "deposits", "deposit amt", "deposit (cr)", "inflow", "cr amt", "credit(inr)");
    private static final List<String> AMOUNT_ALIASES = List.of("amount", "txn amount", "transaction amount");
    private static final List<String> TYPE_ALIASES = List.of("dr/cr", "cr/dr", "type", "d/c", "indicator");
    private static final List<String> BAL_ALIASES = List.of("balance", "closing balance", "running balance", "available balance");
    private static final List<String> REF_ALIASES = List.of("chq./ref.no.", "chq/ref no", "ref no", "utr", "reference", "reference_id");
    private static final List<String> CCY_ALIASES = List.of("currency", "ccy");

    private final BankProfileRegistry profileRegistry;
    private final TransactionSemanticsClassifier classifier;

    public TabularStatementMapper(BankProfileRegistry profileRegistry, TransactionSemanticsClassifier classifier) {
        this.profileRegistry = profileRegistry;
        this.classifier = classifier;
    }

    public ParsedStatementDocument mapGrid(
            List<List<String>> grid, ParserContext ctx, StatementFormat format,
            String method, String version, String cleanText) {
        String sampleText = cleanText != null ? cleanText : flattenSample(grid, 40);
        var det = profileRegistry.detect(ctx.fileName(), sampleText, ctx.bankHint(), ctx.kindHint());

        StatementMetadata meta = new StatementMetadata();
        meta.setFileName(ctx.fileName());
        meta.setFileSha256(ctx.sha256());
        meta.setFileSize(ctx.bytes().length);
        meta.setFormat(format);
        meta.setStatementKind(det.statementKind());
        meta.setBankName(det.bankName());
        meta.setAccountHint(det.accountHint());
        meta.setCardLast4(det.cardLast4());
        meta.setCurrency(det.currency());
        meta.setParserVersion(version);

        int headerIdx = findHeaderRowIndex(grid);
        if (headerIdx < 0) {
            meta.getWarnings().add("Could not identify a column header row in tabular statement.");
            return new ParsedStatementDocument(meta, sampleText, List.of());
        }

        extractPreambleBalances(grid, headerIdx, meta);
        Map<String, Integer> cols = mapColumns(grid.get(headerIdx));
        boolean hasNegEvidence = detectSignedConvention(grid, headerIdx, cols.get("amount"));

        List<String> dateSamples = new ArrayList<>();
        Integer dateCol = cols.get("date") != null ? cols.get("date") : cols.get("valDate");
        if (dateCol != null) {
            for (int r = headerIdx + 1; r < Math.min(grid.size(), headerIdx + 150); r++) {
                String v = cell(grid.get(r), dateCol);
                if (!v.isBlank()) dateSamples.add(v);
            }
        }
        boolean dayFirst = FinancialDateParser.inferDayFirst(dateSamples, det.dayFirstDates());
        LocalDate[] period = FinancialDateParser.extractPeriodRange(sampleText, dayFirst);
        if (period != null) {
            meta.setPeriodStart(period[0]);
            meta.setPeriodEnd(period[1]);
        }

        List<CanonicalStatementRow> rows = new ArrayList<>();
        for (int r = headerIdx + 1; r < grid.size() && rows.size() < 20_000; r++) {
            List<String> line = grid.get(r);
            if (isBlankRow(line)) continue;
            if (tryCaptureSummaryRow(line, meta)) continue;
            CanonicalStatementRow row = buildRow(line, cols, r + 1, meta, dayFirst, hasNegEvidence, method);
            if (row != null) {
                row.setRowIndex(rows.size());
                rows.add(row);
            }
        }
        derivePeriodBounds(meta, rows);
        return new ParsedStatementDocument(meta, sampleText, rows);
    }

    private CanonicalStatementRow buildRow(
            List<String> line, Map<String, Integer> cols, int srcRow,
            StatementMetadata meta, boolean dayFirst, boolean hasNegEvidence, String method) {
        String desc = firstNonBlank(cols.get("desc"), line);
        if (desc.isBlank()) desc = String.join(" ", line).trim();
        if (classifier.isSummaryOrNoiseRow(desc)) return null;

        String debitRaw = cell(line, cols.get("debit"));
        String creditRaw = cell(line, cols.get("credit"));
        String amountRaw = cell(line, cols.get("amount"));
        String typeRaw = cell(line, cols.get("type")).toUpperCase(Locale.ROOT);
        String ccyRaw = cell(line, cols.get("ccy"));
        String rowCcy = !ccyRaw.isBlank() && ccyRaw.length() <= 5 ? ccyRaw.toUpperCase(Locale.ROOT) : meta.getCurrency();

        BigDecimal debit = null;
        BigDecimal credit = null;
        BigDecimal amount = null;
        String direction = "DEBIT";

        var parsedDebit = FinancialAmountParser.parse(debitRaw, rowCcy, false);
        var parsedCredit = FinancialAmountParser.parse(creditRaw, rowCcy, false);
        if (parsedDebit.valid() && parsedDebit.absAmount().compareTo(BigDecimal.ZERO) > 0) {
            debit = parsedDebit.absAmount();
            amount = debit;
            direction = "DEBIT";
            rowCcy = parsedDebit.currency();
        } else if (parsedCredit.valid() && parsedCredit.absAmount().compareTo(BigDecimal.ZERO) > 0) {
            credit = parsedCredit.absAmount();
            amount = credit;
            direction = "CREDIT";
            rowCcy = parsedCredit.currency();
        } else {
            var parsedAmt = FinancialAmountParser.parse(amountRaw, rowCcy, false);
            if (!parsedAmt.valid() || parsedAmt.absAmount().compareTo(BigDecimal.ZERO) == 0) return null;
            amount = parsedAmt.absAmount();
            rowCcy = parsedAmt.currency();
            boolean isCreditType = typeRaw.contains("CR") || "C".equals(typeRaw) || "CREDIT".equals(typeRaw);
            boolean isDebitType = typeRaw.contains("DR") || "D".equals(typeRaw) || "DEBIT".equals(typeRaw);
            if ("CREDIT".equals(parsedAmt.directionOverride()) || isCreditType
                    || (!isDebitType && parsedAmt.directionOverride() == null && cols.get("type") == null
                    && parsedAmt.signedAmount().compareTo(BigDecimal.ZERO) > 0
                    && (hasNegEvidence || amountRaw.contains("+")))) {
                direction = "CREDIT";
                credit = amount;
            } else {
                direction = "DEBIT";
                debit = amount;
            }
        }

        String rawDate = cell(line, cols.get("date"));
        LocalDateTime txDate = FinancialDateParser.parseDateTime(rawDate, dayFirst, meta.getPeriodStart(), meta.getPeriodEnd(), false);
        LocalDate valDate = FinancialDateParser.parseLocalDate(cell(line, cols.get("valDate")), dayFirst, meta.getPeriodStart(), meta.getPeriodEnd(), false);
        var parsedBal = FinancialAmountParser.parse(cell(line, cols.get("balance")), rowCcy, false);

        CanonicalStatementRow row = new CanonicalStatementRow();
        row.setSourcePage(1);
        row.setSourceRow(srcRow);
        row.setExtractionMethod(method);
        row.setRawLine(com.financetracker.ai.ingestion.security.FileValidationService.maskSensitiveText(String.join(" | ", line)));
        row.setTxDate(txDate);
        row.setTxDateIso(txDate != null ? txDate.format(FinancialDateParser.SQLITE_TS) : null);
        row.setValueDate(valDate);
        row.setDescription(desc);
        row.setDebitAmount(debit);
        row.setCreditAmount(credit);
        row.setAmount(amount.setScale(2, RoundingMode.HALF_UP));
        row.setCurrency(rowCcy);
        row.setDirection(direction);
        if (parsedBal.valid()) row.setRunningBalance(parsedBal.signedAmount());
        String ref = cell(line, cols.get("ref"));
        if (!ref.isBlank()) row.setReferenceNumber(ref);
        row.setBankName(meta.getBankName());
        row.setAccountIdentifier(meta.getAccountHint());
        row.setAccountType(meta.getStatementKind() == StatementKind.CREDIT_CARD ? "CREDIT_CARD" : "BANK");
        row.setCardIdentifier(meta.getCardLast4());
        row.setConfidence(txDate != null ? BigDecimal.valueOf(0.95) : BigDecimal.valueOf(0.70));
        if (txDate == null) {
            row.setValidationStatus("NEEDS_REVIEW");
            row.setValidationNotes("Date missing or unparseable: '" + rawDate + "'");
        }
        classifier.classify(row, meta.getStatementKind());
        return row;
    }

    private static boolean detectSignedConvention(List<List<String>> grid, int headerIdx, Integer amtCol) {
        if (amtCol == null) return false;
        for (int r = headerIdx + 1; r < Math.min(grid.size(), headerIdx + 200); r++) {
            String v = cell(grid.get(r), amtCol);
            if (v.startsWith("-") || v.startsWith("(") || v.endsWith("-")) return true;
        }
        return false;
    }

    private static int findHeaderRowIndex(List<List<String>> grid) {
        int bestIdx = -1;
        int bestScore = 0;
        for (int i = 0; i < Math.min(grid.size(), 50); i++) {
            Map<String, Integer> mapped = mapColumns(grid.get(i));
            int score = mapped.size();
            boolean hasDate = mapped.containsKey("date") || mapped.containsKey("valDate");
            boolean hasAmt = mapped.containsKey("debit") || mapped.containsKey("credit") || mapped.containsKey("amount");
            if (hasDate && hasAmt && score > bestScore) {
                bestScore = score;
                bestIdx = i;
            }
        }
        return bestScore >= 3 ? bestIdx : -1;
    }

    private static Map<String, Integer> mapColumns(List<String> row) {
        Map<String, Integer> m = new HashMap<>();
        for (int i = 0; i < row.size(); i++) {
            String h = row.get(i) != null ? row.get(i).trim().toLowerCase(Locale.ROOT) : "";
            if (h.isEmpty()) continue;
            if (!m.containsKey("valDate") && matchesAny(h, VALUE_DATE_ALIASES)) m.put("valDate", i);
            else if (!m.containsKey("date") && matchesAny(h, DATE_ALIASES)) m.put("date", i);
            else if (!m.containsKey("desc") && matchesAny(h, DESC_ALIASES)) m.put("desc", i);
            else if (!m.containsKey("debit") && matchesAny(h, DEBIT_ALIASES)) m.put("debit", i);
            else if (!m.containsKey("credit") && matchesAny(h, CREDIT_ALIASES)) m.put("credit", i);
            else if (!m.containsKey("amount") && matchesAny(h, AMOUNT_ALIASES)) m.put("amount", i);
            else if (!m.containsKey("type") && matchesAny(h, TYPE_ALIASES)) m.put("type", i);
            else if (!m.containsKey("balance") && matchesAny(h, BAL_ALIASES)) m.put("balance", i);
            else if (!m.containsKey("ref") && matchesAny(h, REF_ALIASES)) m.put("ref", i);
            else if (!m.containsKey("ccy") && matchesAny(h, CCY_ALIASES)) m.put("ccy", i);
        }
        return m;
    }

    private static boolean matchesAny(String normHeader, List<String> aliases) {
        String clean = normHeader.replaceAll("[._:/-]+", " ").replaceAll("\\s+", " ").trim();
        for (String a : aliases) {
            if (normHeader.equals(a) || clean.equals(a) || clean.startsWith(a + " ") || clean.endsWith(" " + a)) {
                return true;
            }
        }
        return false;
    }

    private static void extractPreambleBalances(List<List<String>> grid, int headerIdx, StatementMetadata meta) {
        for (int i = 0; i < headerIdx; i++) tryCaptureSummaryRow(grid.get(i), meta);
    }

    private static boolean tryCaptureSummaryRow(List<String> line, StatementMetadata meta) {
        String j = String.join(" ", line).toLowerCase(Locale.ROOT);
        if (j.contains("opening balance")) { findLastAmount(line, meta.getCurrency()).ifPresent(a -> { if (meta.getOpeningBalance() == null) meta.setOpeningBalance(a); }); return true; }
        if (j.contains("previous balance")) { findLastAmount(line, meta.getCurrency()).ifPresent(a -> { if (meta.getPreviousBalance() == null) meta.setPreviousBalance(a); }); return true; }
        if (j.contains("closing balance")) { findLastAmount(line, meta.getCurrency()).ifPresent(meta::setClosingBalance); return true; }
        if (j.contains("total amount due")) { findLastAmount(line, meta.getCurrency()).ifPresent(meta::setTotalAmountDue); return true; }
        if (j.contains("minimum amount due")) { findLastAmount(line, meta.getCurrency()).ifPresent(meta::setMinimumAmountDue); return true; }
        return false;
    }

    private static java.util.Optional<BigDecimal> findLastAmount(List<String> line, String ccy) {
        for (int i = line.size() - 1; i >= 0; i--) {
            var p = FinancialAmountParser.parse(line.get(i), ccy, false);
            if (p.valid()) return java.util.Optional.of(p.signedAmount());
        }
        String joined = String.join(" ", line);
        var m = java.util.regex.Pattern.compile("([+-]?[\\d,]+(?:\\.\\d{1,2})?)").matcher(joined);
        BigDecimal last = null;
        while (m.find()) { var p = FinancialAmountParser.parse(m.group(1), ccy, false); if (p.valid()) last = p.signedAmount(); }
        return java.util.Optional.ofNullable(last);
    }

    private static void derivePeriodBounds(StatementMetadata meta, List<CanonicalStatementRow> rows) {
        LocalDate min = null, max = null;
        for (CanonicalStatementRow r : rows) {
            if (r.getTxDate() == null) continue;
            LocalDate d = r.getTxDate().toLocalDate();
            if (min == null || d.isBefore(min)) min = d;
            if (max == null || d.isAfter(max)) max = d;
        }
        if (meta.getPeriodStart() == null) meta.setPeriodStart(min);
        if (meta.getPeriodEnd() == null) meta.setPeriodEnd(max);
    }

    private static String cell(List<String> row, Integer idx) { return (idx == null || idx < 0 || idx >= row.size() || row.get(idx) == null) ? "" : row.get(idx).trim(); }
    private static String firstNonBlank(Integer idx, List<String> row) { return cell(row, idx); }
    private static boolean isBlankRow(List<String> row) { return row.stream().allMatch(s -> s == null || s.isBlank()); }
    private static String flattenSample(List<List<String>> grid, int maxRows) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < Math.min(grid.size(), maxRows); i++) sb.append(String.join(" ", grid.get(i))).append('\n');
        return sb.toString();
    }
}
