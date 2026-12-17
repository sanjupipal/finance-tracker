package com.financetracker.ai.ingestion.email;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Context-aware monetary candidate disambiguator for multi-amount emails.
 * Never naively selects the first number in an email (which often captures Available Balance,
 * Daily Limit, Minimum Due, or Card Outstanding). Preserves evidence spans for every candidate.
 */
public final class EmailAmountDisambiguator {

    public record AmountCandidate(
            BigDecimal amount,
            String currency,
            String rawSpan,
            String semanticRole,
            String contextWindow,
            double score) {}

    public record AmountSelection(
            BigDecimal selectedAmount,
            String currency,
            String rawSpan,
            String contextWindow,
            List<AmountCandidate> candidates,
            double confidence) {}

    private static final Pattern CURRENCY_AMOUNT = Pattern.compile(
            "(?i)(?:(\\()\\s*)?(?:(INR|Rs\\.?|₹|USD|\\$|EUR|€)\\s*)?([0-9]{1,3}(?:,[0-9]{2,3})+|[0-9]+)"
                    + "(?:\\.([0-9]{1,2}))?(?:\\s*(DR|CR))?(?:\\s*\\))?");

    private static final Pattern EXPLICIT_PREFIX = Pattern.compile(
            "(?i)(?:INR|Rs\\.?|₹|USD|\\$|EUR|€)");

    private EmailAmountDisambiguator() {}

    public static AmountSelection disambiguate(String subject, String body, EmailNotificationType type) {
        String text = ((subject != null ? subject + "\n" : "") + (body != null ? body : "")).trim();
        if (text.isBlank()) {
            return new AmountSelection(null, "INR", "", "", List.of(), 0.0);
        }

        List<AmountCandidate> candidates = new ArrayList<>();
        Matcher m = CURRENCY_AMOUNT.matcher(text);
        while (m.find()) {
            String raw = m.group(0).trim();
            String currToken = m.group(2);
            boolean hasCurrency = currToken != null || raw.contains("DR") || raw.contains("CR")
                    || EXPLICIT_PREFIX.matcher(contextSlice(text, Math.max(0, m.start() - 12), m.start())).find();
            if (!hasCurrency) {
                continue;
            }
            String intPart = m.group(3).replace(",", "");
            if (intPart.length() > 11) {
                continue; // Reference / account number masquerading near currency text
            }
            String fracPart = m.group(4);
            String normalizedNum = fracPart != null ? intPart + "." + fracPart : intPart;
            BigDecimal val;
            try {
                val = new BigDecimal(normalizedNum).setScale(2, RoundingMode.HALF_UP);
            } catch (NumberFormatException ex) {
                continue;
            }
            if (val.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            int ctxStart = Math.max(0, m.start() - 70);
            int ctxEnd = Math.min(text.length(), m.end() + 45);
            String before = text.substring(ctxStart, m.start()).toLowerCase(Locale.ROOT);
            String after = text.substring(m.end(), ctxEnd).toLowerCase(Locale.ROOT);
            String window = text.substring(ctxStart, ctxEnd).replaceAll("\\s+", " ").trim();
            String currency = mapCurrency(currToken);

            String role = classifyRole(before, after, type);
            double score = scoreCandidate(role, before, after, currToken != null);
            candidates.add(new AmountCandidate(val, currency, raw, role, window, score));
        }

        if (candidates.isEmpty()) {
            return new AmountSelection(null, "INR", "", "", List.of(), 0.0);
        }

        List<AmountCandidate> sorted = candidates.stream()
                .sorted(Comparator.comparingDouble(AmountCandidate::score).reversed())
                .toList();
        AmountCandidate best = sorted.get(0);
        if (best.score() < 0.35) {
            return new AmountSelection(null, best.currency(), best.rawSpan(),
                    best.contextWindow(), sorted, Math.max(0.0, best.score()));
        }
        return new AmountSelection(best.amount(), best.currency(), best.rawSpan(),
                best.contextWindow(), sorted, Math.min(0.98, best.score()));
    }

    private static String classifyRole(String before, String after, EmailNotificationType type) {
        String nearestBefore = before.length() > 38 ? before.substring(before.length() - 38) : before;
        if (containsAny(nearestBefore, "available balance", "avl bal", "clr bal", "clear balance",
                "updated balance", "closing balance", "current balance", "ledger balance", "bal is", "balance:")) {
            return "AVAILABLE_BALANCE";
        }
        if (containsAny(nearestBefore, "daily limit", "transaction limit", "daily transaction limit",
                "credit limit", "available limit", "cash limit", "remaining limit", "limit:")) {
            return "LIMIT";
        }
        if (containsAny(nearestBefore, "minimum due", "min due", "minimum amount due",
                "remaining due", "remaining balance", "total amount due", "total due",
                "statement total", "outstanding balance", "outstanding amount")) {
            if (type == EmailNotificationType.CREDIT_CARD_PAYMENT && containsAny(nearestBefore, "paid", "received")) {
                return "PAYMENT_RECEIVED";
            }
            return "STATEMENT_DUE";
        }
        if (containsAny(nearestBefore, "payment received", "received payment", "paid towards", "payment of")) {
            return "PAYMENT_RECEIVED";
        }
        if (containsAny(nearestBefore, "transaction amount", "txn amount", "amount of",
                "debited", "credited", "spent", "charged", "withdrawn", "transferred",
                "paid", "purchase", "refund", "cashback", "emi", "deposited", "bill paid")
                || containsAny(after, "has been debited", "has been credited", "has been received",
                "was spent", "was charged", "was paid", "debited from", "credited to", "towards")) {
            return "TRANSACTION_AMOUNT";
        }
        return "UNKNOWN";
    }

    private static double scoreCandidate(String role, String before, String after, boolean hasExplicitCurr) {
        double base = switch (role) {
            case "TRANSACTION_AMOUNT", "PAYMENT_RECEIVED" -> 0.88;
            case "UNKNOWN" -> 0.52;
            case "STATEMENT_DUE" -> 0.22;
            case "AVAILABLE_BALANCE" -> 0.10;
            case "LIMIT" -> 0.08;
            default -> 0.20;
        };
        if (hasExplicitCurr) base += 0.06;
        if (containsAny(after, "debited", "credited", "charged", "spent", "received", "refunded")) {
            base += 0.05;
        }
        return Math.min(0.99, base);
    }

    private static String mapCurrency(String token) {
        if (token == null) return "INR";
        String up = token.toUpperCase(Locale.ROOT);
        if (up.contains("USD") || up.contains("$")) return "USD";
        if (up.contains("EUR") || up.contains("€")) return "EUR";
        return "INR";
    }

    private static String contextSlice(String s, int from, int to) {
        return from < to ? s.substring(from, to) : "";
    }

    private static boolean containsAny(String haystack, String... needles) {
        for (String n : needles) {
            if (haystack.contains(n)) return true;
        }
        return false;
    }
}
