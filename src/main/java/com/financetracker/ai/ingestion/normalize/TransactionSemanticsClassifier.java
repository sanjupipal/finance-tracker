package com.financetracker.ai.ingestion.normalize;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.rules.SmsPatterns;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Classifies banking and credit card channels, payment references (UTR, UPI ID, Cheque),
 * failed transactions, balance summary rows, add-on cardholders, and clean merchant names.
 */
@Component
public class TransactionSemanticsClassifier {

    private static final Pattern UPI_TX_ID = Pattern.compile("(?i)(?:UPI[-/\\s:]|UPI\\s+TXN\\s+)(?=[A-Z0-9]*\\d)([A-Z0-9]{6,24})");
    private static final Pattern UTR_PATTERN = Pattern.compile("(?i)(?:UTR|IMPS|NEFT|RTGS|REF)[\\s#:/-]*(?=[A-Z0-9]*\\d)([A-Z0-9]{6,24})");
    private static final Pattern CHEQUE_NO = Pattern.compile("(?i)(?:CHQ|CHEQUE)\\s*(?:NO\\.?|#)?\\s*[:#-]?\\s*(\\d{4,10})");
    private static final Pattern ADDON_CARD = Pattern.compile(
            "(?i)(?:ADD[-\\s]?ON\\s+CARD|CARD\\s+NO\\.?|XXXX)[\\s0-9*X-]*?(\\d{4})\\b");
    private static final Pattern BANK_CC_BILL_PAY = Pattern.compile(
            "(?i)(?:CREDIT\\s+CARD|CARD\\s+(?:PAYMENT|BILL)|AUTOPAY.*CARD|SBICARD|SBI\\s+CARD|"
                    + "HDFC\\s+CARD|ICICI\\s+CARD|AXIS\\s+CARD|KOTAK\\s+CARD|CITI\\s+CARD|AMEX|"
                    + "CRED\\s+CLUB|BILLDESK.*CARD|BBPS)");
    private static final Pattern SUMMARY_LINE = Pattern.compile(
            "(?i)^(?:opening balance|closing balance|total amount due|minimum amount due|previous balance|"
                    + "brought forward|carried forward|b/f|c/f|statement summary|account summary|"
                    + "total debits|total credits|page \\d+ of \\d+)\\b.*");
    private static final Pattern FAILED_LINE = Pattern.compile(
            "(?i)\\b(?:failed|declined|unsuccessful|timed out|insufficient balance|insufficient funds)\\b");

    public boolean isSummaryOrNoiseRow(String desc) {
        if (desc == null || desc.isBlank()) return true;
        return SUMMARY_LINE.matcher(desc.trim()).matches();
    }

    public boolean isFailedAttempt(String desc) {
        if (desc == null || desc.isBlank()) return false;
        String u = desc.toLowerCase(Locale.ROOT);
        if (u.contains("reversal") || u.contains("reversed") || u.contains("refund")) return false;
        return FAILED_LINE.matcher(desc).find();
    }

    public void classify(CanonicalStatementRow row, StatementKind kind) {
        String desc = row.getDescription() != null ? row.getDescription() : "";
        String u = desc.toUpperCase(Locale.ROOT);

        extractIdentifiers(row, desc);
        String channel = detectChannel(u, row);
        row.setPaymentChannel(channel);

        boolean isCredit = "CREDIT".equalsIgnoreCase(row.getDirection());
        Classification c = resolveTypeAndSubtype(u, isCredit, kind);
        row.setTxType(c.txType());
        row.setSubtype(c.subtype());

        if (isFailedAttempt(desc)) {
            row.setValidationStatus("FAILED_ATTEMPT");
            row.setValidationNotes("Failed/declined transaction excluded from expenses by default.");
            row.setIncluded(false);
        }

        if (row.getMerchant() == null || row.getMerchant().isBlank()) {
            row.setMerchant(deriveMerchant(desc));
        }
        row.setMerchant(sanitizeField(row.getMerchant(), 140));
        row.setDescription(sanitizeField(desc, 500));
    }

    private record Classification(String txType, String subtype) {}

    private static Classification resolveTypeAndSubtype(String u, boolean isCredit, StatementKind kind) {
        if (isCredit && (u.contains("REVERSAL") || u.contains("REVERSED"))) return new Classification("REFUND", "REVERSAL");
        if (isCredit && (u.contains("REFUND") || u.contains("WAIVER") || u.contains("FEE REVERSAL"))) {
            return new Classification("REFUND", "REFUND");
        }
        if (isCredit && (u.contains("CASHBACK") || u.contains("REWARD CREDIT") || u.contains("REDEMPTION"))) {
            return new Classification("INCOME", "CASHBACK");
        }
        if (kind == StatementKind.CREDIT_CARD && isCredit && (u.contains("PAYMENT") || u.contains("THANK YOU")
                || u.contains("AUTOPAY") || u.contains("BBPS") || u.contains("NEFT") || u.contains("UPI"))) {
            return new Classification("TRANSFER", "CC_PAYMENT");
        }
        if (kind == StatementKind.BANK && !isCredit && BANK_CC_BILL_PAY.matcher(u).find()) {
            return new Classification("TRANSFER", "CC_PAYMENT");
        }
        if (!isCredit && (u.contains("EMI PRINCIPAL") || (u.contains("EMI") && kind == StatementKind.CREDIT_CARD))) {
            return new Classification("EXPENSE", "EMI");
        }
        if (!isCredit && (u.contains("FINANCE CHARGE") || u.contains("INTEREST CHARGE"))) {
            return new Classification("EXPENSE", "INTEREST_CHARGE");
        }
        if (u.contains("AUTO SWEEP") || u.contains("REVERSE SWEEP") || u.contains("SWEEP")) {
            return new Classification("TRANSFER", "AUTO_SWEEP");
        }
        if (u.contains("SIP") || u.contains("MUTUAL FUND") || u.contains("ZERODHA") || u.contains("GROWW")
                || u.contains("CDSL") || u.contains("KUVERA")) {
            return new Classification("INVESTMENT", u.contains("SIP") ? "SIP" : "MUTUAL_FUND");
        }
        if (u.contains("SALARY") || u.contains("PAYROLL")) return new Classification("INCOME", "SALARY");
        if (u.contains("INTEREST") && isCredit) return new Classification("INCOME", "INTEREST");
        if (u.contains("CASH DEPOSIT") || u.contains("CDM")) return new Classification("INCOME", "CASH_DEPOSIT");
        if (u.contains("SELF TRANSFER") || u.contains("OWN ACCOUNT") || u.contains("INTERNAL TRANSFER")) {
            return new Classification("TRANSFER", "SELF_TRANSFER");
        }
        if (isCredit) return new Classification("INCOME", "CREDIT");
        if (u.contains("LOAN") || u.contains("EMI")) return new Classification("EXPENSE", "LOAN_EMI");
        if (u.contains("INSURANCE") || u.contains("LIC ") || u.contains("PREMIUM")) {
            return new Classification("EXPENSE", "INSURANCE");
        }
        if (u.contains("FOREX MARKUP") || u.contains("CONVERSION FEE") || u.contains("CURRENCY MARKUP")) {
            return new Classification("EXPENSE", "FOREX_FEE");
        }
        if (u.contains("ANNUAL FEE") || u.contains("LATE PAYMENT") || u.contains("BANK CHARGE")
                || u.contains("SMS ALERT") || u.contains("GST") || u.contains("IGST")) {
            return new Classification("EXPENSE", u.contains("GST") ? "GST" : "BANK_CHARGE");
        }
        if (u.contains("ATM") || u.contains("CASH WDL")) return new Classification("TRANSFER", "ATM_WITHDRAWAL");
        if (u.contains("NACH") || u.contains("ECS")) return new Classification("EXPENSE", "NACH_AUTO_DEBIT");
        if (u.contains("STANDING INSTRUCTION") || u.contains("SI-")) {
            return new Classification("EXPENSE", "STANDING_INSTRUCTION");
        }
        return new Classification("EXPENSE", "PURCHASE");
    }

    private static String detectChannel(String u, CanonicalStatementRow row) {
        if (row.getUpiTransactionId() != null || u.contains("UPI")) return "UPI";
        if (u.contains("IMPS")) return "IMPS";
        if (u.contains("NEFT")) return "NEFT";
        if (u.contains("RTGS")) return "RTGS";
        if (u.contains("ATM") || u.contains("CASH WDL")) return "ATM";
        if (row.getChequeNumber() != null || u.contains("CHQ") || u.contains("CHEQUE")) return "CHEQUE";
        if (u.contains("NACH") || u.contains("ECS")) return "NACH";
        if (u.contains("POS")) return "POS";
        if (u.contains("PAYTM") || u.contains("PHONEPE WALLET") || u.contains("AMAZON PAY")) return "WALLET";
        if (u.contains("FOREX") || (!"INR".equalsIgnoreCase(row.getCurrency()))) return "FOREX";
        return row.getPaymentChannel() != null ? row.getPaymentChannel() : "BANK_TRANSFER";
    }

    private static void extractIdentifiers(CanonicalStatementRow row, String desc) {
        if (row.getUpiTransactionId() == null) {
            Matcher m = UPI_TX_ID.matcher(desc);
            if (m.find()) row.setUpiTransactionId(m.group(1));
        }
        if (row.getUtrNumber() == null) {
            Matcher m = UTR_PATTERN.matcher(desc);
            if (m.find()) row.setUtrNumber(m.group(1));
        }
        if (row.getChequeNumber() == null) {
            Matcher m = CHEQUE_NO.matcher(desc);
            if (m.find()) row.setChequeNumber(m.group(1));
        }
        if (row.getReferenceNumber() == null) {
            row.setReferenceNumber(row.getUpiTransactionId() != null ? row.getUpiTransactionId()
                    : (row.getUtrNumber() != null ? row.getUtrNumber()
                    : SmsPatterns.extractReferenceId(desc).orElse(null)));
        }
        if (row.getCardIdentifier() == null) {
            Matcher c = ADDON_CARD.matcher(desc);
            if (c.find()) row.setCardIdentifier(c.group(1));
        }
    }

    private static String deriveMerchant(String desc) {
        if (desc == null || desc.isBlank()) return "UNKNOWN";
        if (desc.toUpperCase(Locale.ROOT).startsWith("UPI/") || desc.toUpperCase(Locale.ROOT).startsWith("UPI-")) {
            String[] parts = desc.split("[/-]");
            for (int i = 1; i < parts.length; i++) {
                String p = parts[i].trim().toUpperCase(Locale.ROOT);
                if (p.length() >= 3 && !p.equals("P2M") && !p.equals("P2A") && !p.equals("P2P")
                        && !p.equals("TRF") && !p.chars().allMatch(Character::isDigit) && !p.contains("@")) {
                    return p;
                }
            }
        }
        String extracted = SmsPatterns.extractMerchant("at " + desc);
        if (extracted != null && !"UNKNOWN".equals(extracted)) return extracted;
        String trimmed = desc.replaceAll("\\s+", " ").trim();
        return trimmed.length() > 60 ? trimmed.substring(0, 60).toUpperCase(Locale.ROOT)
                : trimmed.toUpperCase(Locale.ROOT);
    }

    public static String sanitizeField(String value, int maxLen) {
        if (value == null) return null;
        String clean = value.replaceAll("(?i)<script[^>]*>.*?</script>", " ")
                .replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
        if (!clean.isEmpty()) {
            char first = clean.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                clean = "'" + clean;
            }
        }
        return clean.length() > maxLen ? clean.substring(0, maxLen) : clean;
    }
}
