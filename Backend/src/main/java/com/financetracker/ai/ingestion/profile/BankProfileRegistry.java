package com.financetracker.ai.ingestion.profile;

import com.financetracker.ai.ingestion.model.StatementKind;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Registry of 15 Indian banks, major Indian & international credit cards, and international
 * bank/neobank profiles for header/account/currency/date-order auto-detection.
 */
@Component
public class BankProfileRegistry {

    private static final List<BankProfile> PROFILES = List.of(
            indianBank("HDFC", "HDFC Bank", List.of("hdfc bank", "hdfcbank", "hdfc0", "hdfc")),
            indianBank("ICICI", "ICICI Bank", List.of("icici bank", "icicibank", "icic0", "icici")),
            indianBank("SBI", "State Bank of India",
                    List.of("state bank of india", "onlinesbi", "sbin0", "sbi bank", "sbi")),
            indianBank("AXIS", "Axis Bank", List.of("axis bank", "axisbank", "utib0", "axis")),
            indianBank("KOTAK", "Kotak Mahindra Bank",
                    List.of("kotak mahindra", "kotak bank", "kkbk0", "kotak")),
            indianBank("PNB", "Punjab National Bank",
                    List.of("punjab national bank", "punb0", "netpnb", "pnb")),
            indianBank("BOB", "Bank of Baroda", List.of("bank of baroda", "baroda", "barb0", "bob")),
            indianBank("CANARA", "Canara Bank", List.of("canara bank", "cnrb0", "canara")),
            indianBank("UNION", "Union Bank", List.of("union bank of india", "union bank", "ubin0")),
            indianBank("IDFC", "IDFC FIRST Bank", List.of("idfc first", "idfcbank", "idfb0", "idfc")),
            indianBank("INDUSIND", "IndusInd Bank", List.of("indusind", "indb0")),
            indianBank("YES", "Yes Bank", List.of("yes bank", "yesb0", "yesbank")),
            indianBank("FEDERAL", "Federal Bank", List.of("federal bank", "fdrl0", "fedmobile")),
            indianBank("AU", "AU Small Finance Bank", List.of("au small finance", "aubank", "aubl0")),
            indianBank("INDIAN", "Indian Bank", List.of("indian bank", "idib0")),
            new BankProfile("AMEX", "American Express", StatementKind.CREDIT_CARD, "INR", false,
                    List.of("american express", "amex"), List.of("membership rewards", "amex card"),
                    "(?i)(?:card|account)\\s*(?:ending|no\\.?|#)[:\\s*X-]*(\\d{4,5})"),
            new BankProfile("CITI", "Citibank", StatementKind.BANK, "USD", false,
                    List.of("citibank", "citi card", "citicards"), List.of("citi credit", "credit limit"),
                    "(?i)(?:account|card)\\s*(?:no\\.?|ending)[:\\s*X-]*(\\d{4})"),
            new BankProfile("CHASE", "Chase", StatementKind.BANK, "USD", false,
                    List.of("jpmorgan chase", "chase.com", "chase bank"), List.of("chase card", "minimum payment due"),
                    "(?i)(?:account|card)\\s*(?:number|ending)[:\\s*X-]*(\\d{4})"),
            new BankProfile("HSBC", "HSBC", StatementKind.BANK, "GBP", true,
                    List.of("hsbc bank", "hsbc"), List.of("credit limit", "minimum payment"),
                    "(?i)(?:account|card)\\s*(?:no\\.?|number)[:\\s*X-]*(\\d{4})"),
            new BankProfile("SCB", "Standard Chartered", StatementKind.BANK, "INR", true,
                    List.of("standard chartered", "scbl0"), List.of("credit limit", "total amount due"),
                    "(?i)(?:card|a/c)\\s*(?:no\\.?|ending)[:\\s*X-]*(\\d{4})"),
            new BankProfile("REVOLUT", "Revolut", StatementKind.BANK, "EUR", true,
                    List.of("revolut"), List.of(), "(?i)(?:iban|account)[:\\s*X-]*(\\d{4})"),
            new BankProfile("WISE", "Wise", StatementKind.BANK, "USD", true,
                    List.of("wise payments", "transferwise", "wise.com"), List.of(),
                    "(?i)(?:account|ending)[:\\s*X-]*(\\d{4})")
    );

    private static final List<String> CARD_STATEMENT_SIGNALS = List.of(
            "total amount due", "minimum amount due", "minimum payment due",
            "credit card statement", "card no", "card number", "available credit limit",
            "payment due date", "statement generation date", "credit limit",
            "reward points summary", "unbilled", "add-on card", "supplementary card"
    );

    private static final Pattern MASKED_DIGITS = Pattern.compile(
            "(?i)(?:a/c|acct|account|card)\\s*(?:no\\.?|number|ending|xx+|\\*+)?\\s*[:#-]?\\s*[x*]{2,}(\\d{4})");
    private static final Pattern GENERIC_MASKED = Pattern.compile("(?i)(?:xx+|\\*{3,})[-\\s]?(\\d{4})\\b");

    private static BankProfile indianBank(String id, String name, List<String> keywords) {
        return new BankProfile(id, name, StatementKind.BANK, "INR", true, keywords,
                List.of("credit card", "total amount due", "minimum amount due", "card statement"),
                "(?i)(?:a/c|account|card)\\s*(?:no\\.?|number)?\\s*[:#-]?\\s*[x*]*(\\d{4})");
    }

    public record DetectionResult(
            BankProfile profile,
            String bankName,
            StatementKind statementKind,
            String accountHint,
            String cardLast4,
            boolean dayFirstDates,
            String currency
    ) {}

    public DetectionResult detect(String fileName, String text, String bankHint, String kindHint) {
        String sample = ((fileName != null ? fileName : "") + "\n"
                + (text != null ? text.substring(0, Math.min(4000, text.length())) : ""))
                .toLowerCase(Locale.ROOT);

        BankProfile matched = null;
        if (bankHint != null && !bankHint.isBlank()) {
            String bh = bankHint.trim().toLowerCase(Locale.ROOT);
            for (BankProfile p : PROFILES) {
                if (p.id().equalsIgnoreCase(bh) || p.displayName().toLowerCase(Locale.ROOT).contains(bh)
                        || p.issuerKeywords().stream().anyMatch(bh::contains)) {
                    matched = p;
                    break;
                }
            }
        }
        if (matched == null) {
            int bestScore = 0;
            String headerWindow = sample.substring(0, Math.min(600, sample.length()));
            for (BankProfile p : PROFILES) {
                int score = 0;
                for (String kw : p.issuerKeywords()) {
                    if (containsWord(headerWindow, kw)) score += kw.length() * 3 + 20;
                    else if (containsWord(sample, kw)) score += kw.length();
                }
                if (score > bestScore) {
                    bestScore = score;
                    matched = p;
                }
            }
        }

        StatementKind kind = detectKind(sample, kindHint, matched);
        String hint = extractLast4(text != null ? text : fileName, matched);
        String cardLast4 = kind == StatementKind.CREDIT_CARD ? hint : null;
        String bankName = matched != null ? matched.displayName()
                : (bankHint != null && !bankHint.isBlank() ? bankHint.trim() : null);
        boolean dayFirst = matched == null || matched.dayFirstDates();
        String currency = matched != null ? matched.defaultCurrency() : "INR";
        return new DetectionResult(matched, bankName, kind, hint, cardLast4, dayFirst, currency);
    }

    private static StatementKind detectKind(String lowerSample, String kindHint, BankProfile profile) {
        if (kindHint != null && !kindHint.isBlank()) {
            if ("CREDIT_CARD".equalsIgnoreCase(kindHint) || "CARD".equalsIgnoreCase(kindHint)) {
                return StatementKind.CREDIT_CARD;
            }
            if ("BANK".equalsIgnoreCase(kindHint)) {
                return StatementKind.BANK;
            }
        }
        int cardHits = 0;
        for (String sig : CARD_STATEMENT_SIGNALS) {
            if (lowerSample.contains(sig)) cardHits++;
        }
        if (cardHits >= 2 || lowerSample.contains("credit card statement")) {
            return StatementKind.CREDIT_CARD;
        }
        if (profile != null && profile.defaultKind() == StatementKind.CREDIT_CARD) {
            return StatementKind.CREDIT_CARD;
        }
        return cardHits >= 1 && (lowerSample.contains("card") || lowerSample.contains("statement"))
                ? StatementKind.CREDIT_CARD : StatementKind.BANK;
    }

    public static Optional<String> extractMaskedDigits(String text) {
        if (text == null || text.isBlank()) return Optional.empty();
        Matcher m = MASKED_DIGITS.matcher(text);
        if (m.find()) return Optional.of(m.group(1));
        Matcher g = GENERIC_MASKED.matcher(text);
        if (g.find()) return Optional.of(g.group(1));
        return Optional.empty();
    }

    private static String extractLast4(String text, BankProfile profile) {
        if (text == null) return null;
        if (profile != null && profile.accountRegex() != null) {
            Matcher pm = Pattern.compile(profile.accountRegex()).matcher(text);
            if (pm.find()) {
                String digits = pm.group(1);
                return digits.length() > 4 ? digits.substring(digits.length() - 4) : digits;
            }
        }
        return extractMaskedDigits(text).orElse(null);
    }

    private static boolean containsWord(String text, String keyword) {
        if (keyword.length() <= 4 && keyword.chars().allMatch(Character::isLetterOrDigit)) {
            return Pattern.compile("(?<![a-z0-9])" + Pattern.quote(keyword) + "(?![a-z0-9])").matcher(text).find();
        }
        return text.contains(keyword);
    }

    /** Maps bank variants ("HDFC", "HDFC Bank", "HDFCBANK") to a canonical matching key. */
    public static String canonicalBankKey(String bankOrInst) {
        if (bankOrInst == null || bankOrInst.isBlank()) return "";
        String low = bankOrInst.trim().toLowerCase(Locale.ROOT);
        for (BankProfile p : PROFILES) {
            if (p.id().equalsIgnoreCase(low) || p.displayName().toLowerCase(Locale.ROOT).equals(low)
                    || p.issuerKeywords().stream().anyMatch(kw -> containsWord(low, kw))) {
                return p.id();
            }
        }
        return low.replaceAll("[^a-z0-9]+", "");
    }
}
