package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialAmountParser;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor.PositionedCell;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor.VisualRow;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Resolves coordinate-based PDF table column bands across shifted/headerless pages
 * and extracts bank/credit-card statement metadata lines.
 */
@Component
public class PdfColumnMapper {

    public record ColumnBand(String role, float minX, float maxX, float centerX) {}

    private static final Pattern FOOTER_NOISE = Pattern.compile(
            "(?i)^(?:page\\s+\\d+(?:\\s+of\\s+\\d+)?|this is a computer generated|statement of account|"
                    + "\\*\\*?end of statement\\*?\\*?|important information|terms and conditions|"
                    + "registered office|gstin|ifsc|micr|customer care).*");

    public List<ColumnBand> detectHeaderBands(VisualRow row) {
        List<PositionedCell> cells = row.cells();
        if (cells.size() < 3) return List.of();
        Map<String, ColumnBand> found = new HashMap<>();
        for (int i = 0; i < cells.size(); i++) {
            PositionedCell c = cells.get(i);
            String role = classifyHeader(c.text());
            if (role != null && !found.containsKey(role)) {
                float left = i == 0 ? Math.max(0f, c.x() - 18f) : (cells.get(i - 1).endX() + c.x()) / 2f;
                float right = i == cells.size() - 1 ? c.endX() + 80f : (c.endX() + cells.get(i + 1).x()) / 2f;
                found.put(role, new ColumnBand(role, left, right, (c.x() + c.endX()) / 2f));
            }
        }
        boolean hasDate = found.containsKey("date") || found.containsKey("valDate");
        boolean hasMoney = found.containsKey("debit") || found.containsKey("credit") || found.containsKey("amount");
        if (hasDate && hasMoney && found.size() >= 3) {
            return List.copyOf(found.values());
        }
        return List.of();
    }

    public Map<String, String> assignCellsToBands(VisualRow row, List<ColumnBand> bands) {
        Map<String, String> out = new HashMap<>();
        for (PositionedCell cell : row.cells()) {
            float mid = (cell.x() + cell.endX()) / 2f;
            String bestRole = null;
            float bestDist = Float.MAX_VALUE;
            for (ColumnBand b : bands) {
                boolean inside = (mid >= b.minX() - 12f && mid <= b.maxX() + 12f)
                        || (cell.x() <= b.maxX() && cell.endX() >= b.minX());
                float dist = Math.abs(mid - b.centerX());
                if (inside && dist < bestDist) {
                    bestDist = dist;
                    bestRole = b.role();
                }
            }
            if (bestRole == null) {
                for (ColumnBand b : bands) {
                    float dist = Math.abs(mid - b.centerX());
                    if (dist < 42f && dist < bestDist) {
                        bestDist = dist;
                        bestRole = b.role();
                    }
                }
            }
            if (bestRole != null) {
                out.merge(bestRole, cell.text(), (a, b) -> a + " " + b);
            }
        }
        return out;
    }

    public boolean isFooterOrBoilerplate(String joinedText) {
        if (joinedText == null || joinedText.isBlank()) return true;
        return FOOTER_NOISE.matcher(joinedText.trim()).matches();
    }

    public boolean captureStatementSummary(String joinedText, StatementMetadata meta) {
        if (joinedText == null || joinedText.isBlank()) return false;
        String low = joinedText.toLowerCase(Locale.ROOT);
        boolean matched = false;
        if (low.contains("opening balance") || low.startsWith("b/f") || low.contains("brought forward")) {
            extractAfterLabel(joinedText, "opening balance|b/f|brought forward", meta.getCurrency())
                    .ifPresent(a -> { if (meta.getOpeningBalance() == null) meta.setOpeningBalance(a); });
            matched = true;
        }
        if (low.contains("closing balance") || low.startsWith("c/f") || low.contains("carried forward")) {
            extractAfterLabel(joinedText, "closing balance|c/f|carried forward", meta.getCurrency())
                    .ifPresent(meta::setClosingBalance);
            matched = true;
        }
        if (low.contains("previous balance") || low.contains("prev balance")) {
            extractAfterLabel(joinedText, "previous balance|prev balance", meta.getCurrency())
                    .ifPresent(a -> { if (meta.getPreviousBalance() == null) meta.setPreviousBalance(a); });
            matched = true;
        }
        if (low.contains("total amount due") || low.contains("new balance") || low.contains("total due")) {
            extractAfterLabel(joinedText, "total amount due|new balance|total due", meta.getCurrency())
                    .ifPresent(meta::setTotalAmountDue);
            matched = true;
        }
        if (low.contains("minimum amount due") || low.contains("min amount due") || low.contains("minimum payment")) {
            extractAfterLabel(joinedText, "minimum amount due|min amount due|minimum payment", meta.getCurrency())
                    .ifPresent(meta::setMinimumAmountDue);
            matched = true;
        }
        if (low.contains("credit limit") && !low.contains("available")) {
            extractAfterLabel(joinedText, "credit limit", meta.getCurrency()).ifPresent(meta::setCreditLimit);
            matched = true;
        }
        if (low.contains("payment due date")) {
            var d = FinancialDateParser.parseLocalDate(joinedText, true, null, null, false);
            if (d != null) meta.setPaymentDueDate(d);
            matched = true;
        }
        return matched;
    }

    public void inferMissingDirectionsFromRunningBalance(List<CanonicalStatementRow> rows, BigDecimal openingBalance) {
        if (rows.isEmpty()) return;
        boolean descending = rows.size() >= 2 && rows.get(0).getTxDate() != null
                && rows.get(rows.size() - 1).getTxDate() != null
                && rows.get(0).getTxDate().isAfter(rows.get(rows.size() - 1).getTxDate());
        int start = descending ? rows.size() - 1 : 0;
        int step = descending ? -1 : 1;
        BigDecimal prevBal = openingBalance;
        for (int i = start; i >= 0 && i < rows.size(); i += step) {
            CanonicalStatementRow curr = rows.get(i);
            if (curr.getRunningBalance() != null && curr.getAmount() != null && prevBal != null) {
                BigDecimal diff = curr.getRunningBalance().subtract(prevBal);
                if (curr.getDebitAmount() == null && curr.getCreditAmount() == null
                        && diff.abs().subtract(curr.getAmount()).abs().compareTo(new BigDecimal("0.05")) <= 0) {
                    boolean credit = diff.compareTo(BigDecimal.ZERO) > 0;
                    curr.setDirection(credit ? "CREDIT" : "DEBIT");
                    curr.setCreditAmount(credit ? curr.getAmount() : null);
                    curr.setDebitAmount(credit ? null : curr.getAmount());
                }
            }
            if (curr.getRunningBalance() != null) prevBal = curr.getRunningBalance();
        }
        for (CanonicalStatementRow r : rows) {
            if (r.getDebitAmount() == null && r.getCreditAmount() == null && r.getAmount() != null) {
                r.setDirection("DEBIT");
                r.setDebitAmount(r.getAmount());
            }
        }
    }

    private static java.util.Optional<BigDecimal> extractAfterLabel(String text, String labels, String ccy) {
        String cleaned = text.replaceAll("(?i)\\bpage\\s+\\d+(?:\\s+of\\s+\\d+)?\\b", "");
        Pattern p = Pattern.compile("(?i)(?:" + labels + ")[^0-9\\r\\n(-]{0,16}([₹$€£(+-]*\\s*[\\d,]+(?:\\.\\d{1,2})?[)-]?)");
        Matcher m = p.matcher(cleaned);
        if (m.find()) {
            var parsed = FinancialAmountParser.parse(m.group(1), ccy, false);
            if (parsed.valid()) return java.util.Optional.of(parsed.signedAmount());
        }
        return java.util.Optional.empty();
    }

    private static String classifyHeader(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String clean = raw.trim().toLowerCase(Locale.ROOT).replaceAll("[._:/-]+", " ").replaceAll("\\s+", " ").trim();
        if (clean.contains("value date") || clean.equals("val date") || clean.contains("post date")) return "valDate";
        if (clean.equals("date") || clean.contains("txn date") || clean.contains("tran date")
                || clean.contains("transaction date") || clean.contains("trans date")) return "date";
        if (clean.contains("narration") || clean.contains("description") || clean.contains("particular")
                || clean.contains("detail") || clean.contains("remark") || clean.contains("merchant")) return "desc";
        if (clean.equals("debit") || clean.contains("withdrawal") || clean.contains("debit amt")
                || clean.contains("debit amount") || clean.equals("dr") || clean.equals("dr amt")) return "debit";
        if (clean.equals("credit") || clean.contains("deposit") || clean.contains("credit amt")
                || clean.contains("credit amount") || clean.equals("cr") || clean.equals("cr amt")) return "credit";
        if (clean.contains("amount")) return "amount";
        if (clean.equals("dr cr") || clean.equals("cr dr") || clean.equals("type") || clean.equals("d c") || clean.equals("indicator")) return "type";
        if (clean.equals("currency") || clean.equals("ccy")) return "ccy";
        if (clean.contains("balance") || clean.equals("bal")) return "balance";
        if (clean.contains("chq") || clean.contains("ref") || clean.equals("utr")) return "ref";
        return null;
    }
}
