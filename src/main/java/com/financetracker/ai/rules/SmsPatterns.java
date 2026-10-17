package com.financetracker.ai.rules;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Multi-format SMS/notification pattern library for Indian banks,
 * UPI, credit cards, and wallets.
 */
public final class SmsPatterns {

    private SmsPatterns() {}

    // --- Amount patterns ---
    public static final Pattern AMOUNT_GENERAL = Pattern.compile(
            "(?:Rs\\.?|INR|₹)\\s*([\\d,]+(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE);

    // --- Account reference patterns ---
    public static final Pattern ACCOUNT_LAST4 = Pattern.compile(
            "(?:a/c|acct|account|A/C)\\s*(?:no\\.?\\s*)?(?:XX|xx|[*Xx]+)?(\\d{4})",
            Pattern.CASE_INSENSITIVE);
    public static final Pattern CARD_LAST4 = Pattern.compile(
            "(?:card|Card|CARD)\\s+(?:ending|no\\.?)?\\s*(?:XX|xx)?(\\d{4})",
            Pattern.CASE_INSENSITIVE);

    // --- Merchant extraction patterns (tried in order) ---
    private static final Pattern[] MERCHANT_PATTERNS = {
        Pattern.compile("(?:at|to|for|from)\\s+([A-Za-z][A-Za-z0-9 .&'-]{2,30}?)\\s*(?:via|on|ref|UPI|\\.|$)",
                Pattern.CASE_INSENSITIVE),
        Pattern.compile("Info:\\s*([A-Za-z][A-Za-z0-9 .&'-]{2,30})", Pattern.CASE_INSENSITIVE),
        Pattern.compile("VPA\\s*[:\\-]?\\s*([a-zA-Z0-9.]+)@", Pattern.CASE_INSENSITIVE),
    };

    // --- Institution detection ---
    private static final String[][] INSTITUTIONS = {
        {"SBI", "STATE BANK"},
        {"HDFC", "HDFC"},
        {"ICICI", "ICICI"},
        {"AXIS", "AXIS"},
        {"KOTAK", "KOTAK"},
        {"PNB", "PUNJAB NATIONAL"},
        {"BOB", "BANK OF BARODA"},
        {"CANARA", "CANARA"},
        {"IDBI", "IDBI"},
        {"YES BANK", "YESBANK"},
        {"INDUSIND", "INDUSIND"},
        {"FEDERAL", "FEDERAL"},
        {"RBL", "RBL"},
        {"BOI", "BANK OF INDIA"},
        {"UNION", "UNION BANK"},
    };

    private static final String[][] WALLETS = {
        {"Paytm", "PAYTM"},
        {"PhonePe", "PHONEPE"},
        {"GPay", "GOOGLEPAY", "GOOGLE PAY", "GPAY"},
        {"Amazon Pay", "AMAZONPAY", "AMAZON PAY"},
    };

    // --- Type classification keywords ---
    public static final String[] INCOME_KEYWORDS = {
        "credited", "received", "deposited", "refund", "cashback",
        "salary", "reversed", "credit"
    };
    public static final String[] EXPENSE_KEYWORDS = {
        "debited", "spent", "paid", "withdrawn", "charged",
        "purchase", "payment", "debit", "deducted"
    };
    public static final String[] INVESTMENT_KEYWORDS = {"sip", "mutual fund", "investment"};
    public static final String[] TRANSFER_KEYWORDS = {"transferred", "neft", "rtgs", "imps"};

    /** Detect the institution name from message text. */
    public static String detectInstitution(String text) {
        String upper = text.toUpperCase();
        for (String[] inst : INSTITUTIONS) {
            for (int i = 1; i < inst.length; i++) {
                if (upper.contains(inst[i])) return inst[0];
            }
        }
        return null;
    }

    /** Detect wallet name from message text. */
    public static String detectWallet(String text) {
        String upper = text.toUpperCase();
        for (String[] w : WALLETS) {
            for (int i = 1; i < w.length; i++) {
                if (upper.contains(w[i])) return w[0];
            }
        }
        return null;
    }

    /** Extract amount from text. Returns null if not found. */
    public static BigDecimal extractAmount(String text) {
        Matcher m = AMOUNT_GENERAL.matcher(text);
        if (m.find()) {
            try {
                return new BigDecimal(m.group(1).replace(",", ""));
            } catch (NumberFormatException ignored) { /* fall through */ }
        }
        return null;
    }

    /** Classify transaction type from text keywords. */
    public static String classifyType(String text) {
        String lower = text.toLowerCase();
        for (String kw : INCOME_KEYWORDS) {
            if (lower.contains(kw)) return "INCOME";
        }
        for (String kw : EXPENSE_KEYWORDS) {
            if (lower.contains(kw)) return "EXPENSE";
        }
        for (String kw : INVESTMENT_KEYWORDS) {
            if (lower.contains(kw)) return "INVESTMENT";
        }
        for (String kw : TRANSFER_KEYWORDS) {
            if (lower.contains(kw)) return "TRANSFER";
        }
        return null;
    }

    /** Extract merchant/payee name from text. Returns "UNKNOWN" if not found. */
    public static String extractMerchant(String text) {
        for (Pattern p : MERCHANT_PATTERNS) {
            Matcher m = p.matcher(text);
            if (m.find()) {
                String name = m.group(1).trim();
                if (!name.isBlank() && name.length() >= 2) {
                    return name.toUpperCase();
                }
            }
        }
        return "UNKNOWN";
    }

    /** Extract account last-4 digits (bank account). */
    public static Optional<String> extractAccountHint(String text) {
        Matcher m = ACCOUNT_LAST4.matcher(text);
        if (m.find()) return Optional.of(m.group(1));
        return Optional.empty();
    }

    /** Extract card last-4 digits (credit/debit card). */
    public static Optional<String> extractCardHint(String text) {
        Matcher m = CARD_LAST4.matcher(text);
        if (m.find()) return Optional.of(m.group(1));
        return Optional.empty();
    }
}
