package com.financetracker.ai.ingestion.normalize;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Deterministic BigDecimal monetary parser handling Indian/Western/European separators,
 * whole numbers, parentheses, DR/CR prefixes & suffixes, multi-currency symbols, and OCR digit fixes.
 */
public final class FinancialAmountParser {

    public record ParsedAmount(
            BigDecimal signedAmount,
            BigDecimal absAmount,
            String directionOverride,
            String currency,
            boolean valid
    ) {}

    private static final Pattern EURO_COMMA = Pattern.compile("^-?\\d+(?:\\.\\d{3})+,\\d{1,2}$");
    private static final Pattern DR_CR_EDGE = Pattern.compile("(?i)^(?:(CR|DR)\\.?\\s+)?(.+?)(?:\\s*(CR|DR)\\.?)?$");

    private FinancialAmountParser() {}

    public static ParsedAmount parse(String raw, String defaultCurrency, boolean allowOcrRepair) {
        String cur = defaultCurrency != null ? defaultCurrency : "INR";
        if (raw == null || raw.isBlank()) {
            return new ParsedAmount(null, null, null, cur, false);
        }
        String s = raw.trim();
        String detectedCur = detectCurrency(s, cur);

        boolean parenthesesNeg = s.startsWith("(") && s.endsWith(")");
        if (parenthesesNeg) {
            s = s.substring(1, s.length() - 1).trim();
        }
        String dir = null;
        Matcher edge = DR_CR_EDGE.matcher(s);
        if (edge.matches()) {
            String marker = edge.group(3) != null ? edge.group(3) : edge.group(1);
            if (marker != null) {
                dir = "CR".equalsIgnoreCase(marker) ? "CREDIT" : "DEBIT";
            }
            s = edge.group(2).trim();
        }

        boolean trailingNeg = s.endsWith("-") && !s.startsWith("-") && s.length() > 1;
        if (trailingNeg) {
            s = s.substring(0, s.length() - 1).trim();
        }
        s = stripCurrencyAndSpaces(s);
        if (s.isEmpty() || "-".equals(s) || "--".equals(s) || "NA".equalsIgnoreCase(s)) {
            return new ParsedAmount(null, null, null, detectedCur, false);
        }
        if (allowOcrRepair) {
            s = repairOcrDigits(s);
        }
        BigDecimal num = parseNormalizedNumber(s);
        if (num == null) {
            return new ParsedAmount(null, null, null, detectedCur, false);
        }
        if ((parenthesesNeg || trailingNeg) && num.compareTo(BigDecimal.ZERO) > 0) {
            num = num.negate();
        }
        if (dir == null) {
            if (num.compareTo(BigDecimal.ZERO) < 0) dir = "DEBIT";
        }
        BigDecimal scaled = num.setScale(2, RoundingMode.HALF_UP);
        return new ParsedAmount(scaled, scaled.abs(), dir, detectedCur, true);
    }

    public static String detectCurrency(String text, String fallback) {
        String fb = fallback != null ? fallback : "INR";
        if (text == null) return fb;
        String u = text.toUpperCase(Locale.ROOT);
        if (text.contains("₹") || u.contains("INR") || u.contains("RS.")) return "INR";
        if (u.contains("USD") || text.contains("$")) return "USD";
        if (u.contains("EUR") || text.contains("€")) return "EUR";
        if (u.contains("GBP") || text.contains("£")) return "GBP";
        if (u.contains("AED")) return "AED";
        if (u.contains("SGD")) return "SGD";
        if (u.contains("JPY") || text.contains("¥")) return "JPY";
        if (u.contains("CHF")) return "CHF";
        if (u.contains("CAD")) return "CAD";
        if (u.contains("AUD")) return "AUD";
        return fb;
    }

    private static String stripCurrencyAndSpaces(String raw) {
        return raw.replaceAll("(?i)(?:INR|USD|EUR|GBP|AED|SGD|JPY|CHF|CAD|AUD|CNY|HKD|RS\\.?|₹|\\$|€|£|¥)", "")
                .replace(" ", "")
                .replace("\u00A0", "")
                .trim();
    }

    private static BigDecimal parseNormalizedNumber(String token) {
        String n = token;
        if (EURO_COMMA.matcher(n).matches()) {
            n = n.replace(".", "").replace(',', '.');
        } else if (n.indexOf('.') >= 0) {
            n = n.replace(",", "");
        } else if (n.matches("^-?\\d+,\\d{1,2}$")) {
            n = n.replace(',', '.');
        } else {
            n = n.replace(",", "");
        }
        if (n.startsWith("+")) n = n.substring(1);
        try {
            return new BigDecimal(n);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String repairOcrDigits(String s) {
        return s.replace('O', '0').replace('o', '0')
                .replace('l', '1').replace('I', '1')
                .replace('S', '5');
    }
}
