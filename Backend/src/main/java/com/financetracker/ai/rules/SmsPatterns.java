package com.financetracker.ai.rules;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Multi-format SMS/notification pattern library for Indian banks,
 * UPI, credit cards, wallets, dates, and UTR/RRN references.
 */
public final class SmsPatterns {

    private SmsPatterns() {}

    public static final Pattern AMOUNT_GENERAL = Pattern.compile(
            "(?:Rs\\.?|INR|₹)\\s*([\\d,]+(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE);
    public static final Pattern ACCOUNT_LAST4 = Pattern.compile(
            "(?:a/c|acct|account|A/C)\\s*(?:no\\.?\\s*)?(?:XX|xx|[*Xx]+)?(\\d{4})",
            Pattern.CASE_INSENSITIVE);
    public static final Pattern CARD_LAST4 = Pattern.compile(
            "(?:card|Card|CARD)\\s+(?:ending|no\\.?)?\\s*(?:XX|xx|[*]+)?(\\d{4})",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern REF_PATTERN = Pattern.compile(
            "(?:UPI\\s*Ref(?:\\s*No\\.?)?|UTR|RRN|Ref(?:\\s*No\\.?)?|Txn\\s*ID)\\s*[:#\\-]?\\s*([A-Za-z0-9]{6,30})",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern DATE_TEXT = Pattern.compile(
            "(?:on|dated|dt)?\\s*(\\d{1,2}[-/](?:\\d{1,2}|[A-Za-z]{3})[-/]\\d{2,4})(?:\\s+(?:at\\s+)?(\\d{2}:\\d{2}(?::\\d{2})?))?",
            Pattern.CASE_INSENSITIVE);
    private static final DateTimeFormatter[] DATE_FORMATS = {
        new DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("d-MMM-yy").toFormatter(Locale.ENGLISH),
        new DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("d-MMM-yyyy").toFormatter(Locale.ENGLISH),
        DateTimeFormatter.ofPattern("d-M-yyyy"),
        DateTimeFormatter.ofPattern("d/M/yyyy"),
        DateTimeFormatter.ofPattern("d-M-yy"),
        DateTimeFormatter.ofPattern("d/M/yy")
    };

    private static final Pattern[] MERCHANT_PATTERNS = {
        Pattern.compile("(?:at|to|for|from)\\s+([A-Za-z][A-Za-z0-9 .&'-]{2,30}?)(?:\\s+(?:via|on|ref|UPI)\\b|\\s*(?:\\.|$))",
                Pattern.CASE_INSENSITIVE),
        Pattern.compile("Info:\\s*([A-Za-z][A-Za-z0-9 .&'-]{2,30})", Pattern.CASE_INSENSITIVE),
        Pattern.compile("VPA\\s*[:\\-]?\\s*([a-zA-Z0-9._-]+)@", Pattern.CASE_INSENSITIVE),
    };

    private static final String[][] INSTITUTIONS = {
        {"SBI", "STATE BANK", "SBI"}, {"HDFC", "HDFC"}, {"ICICI", "ICICI"},
        {"AXIS", "AXIS"}, {"KOTAK", "KOTAK"}, {"PNB", "PUNJAB NATIONAL"},
        {"BOB", "BANK OF BARODA"}, {"CANARA", "CANARA"}, {"IDBI", "IDBI"},
        {"YES BANK", "YESBANK", "YES BANK"}, {"INDUSIND", "INDUSIND"},
        {"FEDERAL", "FEDERAL"}, {"RBL", "RBL"}, {"BOI", "BANK OF INDIA"}, {"UNION", "UNION BANK"}
    };

    private static final String[][] WALLETS = {
        {"Paytm", "PAYTM"}, {"PhonePe", "PHONEPE"},
        {"GPay", "GOOGLEPAY", "GOOGLE PAY", "GPAY"}, {"Amazon Pay", "AMAZONPAY", "AMAZON PAY"}
    };

    public static final String[] REFUND_KEYWORDS = {"refund", "reversed", "reversal", "cashback"};
    public static final String[] CC_PAYMENT_KEYWORDS = {
        "credit card payment", "card bill payment", "payment received towards credit card",
        "paid towards your credit card", "cc bill"
    };
    public static final String[] ATM_KEYWORDS = {"withdrawn at atm", "atm withdrawal", "cash withdrawal", "atm wdl"};
    public static final String[] EXPENSE_KEYWORDS = {
        "debited", "spent", "paid", "withdrawn", "charged", "purchase", "deducted", "used at"
    };
    public static final String[] INCOME_KEYWORDS = {
        "credited", "received", "deposited", "salary"
    };
    public static final String[] INVESTMENT_KEYWORDS = {"sip", "mutual fund", "investment", "folio"};
    public static final String[] TRANSFER_KEYWORDS = {"transferred", "neft", "rtgs", "imps", "self transfer"};

    public static String detectInstitution(String text) {
        if (text == null) return null;
        String upper = text.toUpperCase(Locale.ROOT);
        for (String[] inst : INSTITUTIONS) {
            for (int i = 1; i < inst.length; i++) {
                if (upper.contains(inst[i])) return inst[0];
            }
        }
        return null;
    }

    public static String detectWallet(String text) {
        if (text == null) return null;
        String upper = text.toUpperCase(Locale.ROOT);
        for (String[] w : WALLETS) {
            for (int i = 1; i < w.length; i++) {
                if (upper.contains(w[i])) return w[0];
            }
        }
        return null;
    }

    public static BigDecimal extractAmount(String text) {
        if (text == null) return null;
        Matcher m = AMOUNT_GENERAL.matcher(text);
        if (m.find()) {
            try {
                return new BigDecimal(m.group(1).replace(",", ""));
            } catch (NumberFormatException ignored) { /* fall through */ }
        }
        return null;
    }

    /** Precedence-ordered classification: prevents "Credit Card ... debited" matching INCOME. */
    public static String classifyType(String text) {
        if (text == null) return null;
        String lower = text.toLowerCase(Locale.ROOT);
        for (String kw : REFUND_KEYWORDS) if (lower.contains(kw)) return "REFUND";
        if (isCreditCardBillPayment(lower)) return "TRANSFER";
        for (String kw : ATM_KEYWORDS) if (lower.contains(kw)) return "TRANSFER";
        for (String kw : INVESTMENT_KEYWORDS) if (lower.contains(kw)) return "INVESTMENT";
        for (String kw : EXPENSE_KEYWORDS) if (lower.contains(kw)) return "EXPENSE";
        for (String kw : INCOME_KEYWORDS) if (lower.contains(kw)) return "INCOME";
        for (String kw : TRANSFER_KEYWORDS) if (lower.contains(kw)) return "TRANSFER";
        return null;
    }

    public static String detectSubtype(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        if (isCreditCardBillPayment(lower)) return "CC_BILL_PAYMENT";
        for (String kw : ATM_KEYWORDS) if (lower.contains(kw)) return "CASH_WITHDRAWAL";
        return null;
    }

    private static boolean isCreditCardBillPayment(String lower) {
        for (String kw : CC_PAYMENT_KEYWORDS) {
            if (lower.contains(kw)) return true;
        }
        return lower.contains("towards") && lower.contains("credit card")
                && (lower.contains("payment") || lower.contains("received") || lower.contains("paid"));
    }

    public static String detectPaymentMethod(String text) {
        String upper = text.toUpperCase(Locale.ROOT);
        if (upper.contains("UPI")) return "UPI";
        if (upper.contains("CREDIT CARD") || upper.contains("DEBIT CARD") || CARD_LAST4.matcher(text).find()) {
            return "CARD";
        }
        if (upper.contains("IMPS")) return "IMPS";
        if (upper.contains("NEFT")) return "NEFT";
        if (upper.contains("RTGS")) return "RTGS";
        if (upper.contains("ATM")) return "ATM";
        if (detectWallet(text) != null) return "WALLET";
        return null;
    }

    public static Optional<String> extractReferenceId(String text) {
        Matcher m = REF_PATTERN.matcher(text);
        if (m.find()) return Optional.of(m.group(1).trim());
        return Optional.empty();
    }

    public static Optional<LocalDateTime> extractTxDate(String text) {
        Matcher m = DATE_TEXT.matcher(text);
        if (m.find()) {
            String rawDate = m.group(1).replace('/', '-');
            String rawTime = m.group(2);
            for (DateTimeFormatter fmt : DATE_FORMATS) {
                try {
                    LocalDate d = LocalDate.parse(rawDate, fmt);
                    if (rawTime != null && !rawTime.isBlank()) {
                        String normTime = rawTime.length() == 5 ? rawTime + ":00" : rawTime;
                        return Optional.of(LocalDateTime.of(d, java.time.LocalTime.parse(normTime)));
                    }
                    return Optional.of(d.atTime(12, 0));
                } catch (Exception ignored) { /* try next format */ }
            }
        }
        return Optional.empty();
    }

    public static String extractMerchant(String text) {
        for (Pattern p : MERCHANT_PATTERNS) {
            Matcher m = p.matcher(text);
            if (m.find()) {
                String name = m.group(1).trim();
                if (!name.isBlank() && name.length() >= 2) {
                    return name.toUpperCase(Locale.ROOT);
                }
            }
        }
        return "UNKNOWN";
    }

    public static Optional<String> extractAccountHint(String text) {
        Matcher m = ACCOUNT_LAST4.matcher(text);
        return m.find() ? Optional.of(m.group(1)) : Optional.empty();
    }

    public static Optional<String> extractCardHint(String text) {
        Matcher m = CARD_LAST4.matcher(text);
        return m.find() ? Optional.of(m.group(1)) : Optional.empty();
    }
}
