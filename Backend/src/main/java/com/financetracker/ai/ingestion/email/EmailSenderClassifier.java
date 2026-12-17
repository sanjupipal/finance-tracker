package com.financetracker.ai.ingestion.email;

import com.financetracker.ai.rules.SmsPatterns;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Extracts sender address/domain and verifies against known Indian banks, card issuers, and fintechs. */
public final class EmailSenderClassifier {

    public record SenderInfo(
            String emailAddress,
            String domain,
            String institution,
            boolean verifiedFinancialSender,
            double confidence) {}

    private static final Pattern EMAIL_BRACKET = Pattern.compile("<([^<>@\\s]+@[^<>\\s]+)>");
    private static final Pattern EMAIL_PLAIN = Pattern.compile("([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})");

    private static final Map<String, String> DOMAIN_MAP = Map.ofEntries(
            Map.entry("hdfcbank.net", "HDFC Bank"),
            Map.entry("hdfcbank.com", "HDFC Bank"),
            Map.entry("icicibank.com", "ICICI Bank"),
            Map.entry("sbi.co.in", "SBI"),
            Map.entry("sbicard.com", "SBI Card"),
            Map.entry("axisbank.com", "Axis Bank"),
            Map.entry("kotak.com", "Kotak Mahindra Bank"),
            Map.entry("pnb.co.in", "Punjab National Bank"),
            Map.entry("bankofbaroda.co.in", "Bank of Baroda"),
            Map.entry("canarabank.com", "Canara Bank"),
            Map.entry("unionbankofindia.co.in", "Union Bank of India"),
            Map.entry("idfcfirstbank.com", "IDFC FIRST Bank"),
            Map.entry("indusind.com", "IndusInd Bank"),
            Map.entry("yesbank.in", "Yes Bank"),
            Map.entry("federalbank.co.in", "Federal Bank"),
            Map.entry("aubank.in", "AU Small Finance Bank"),
            Map.entry("indianbank.co.in", "Indian Bank"),
            Map.entry("americanexpress.com", "American Express"),
            Map.entry("zerodha.com", "Zerodha"),
            Map.entry("groww.in", "Groww"),
            Map.entry("paytm.com", "Paytm"),
            Map.entry("phonepe.com", "PhonePe"),
            Map.entry("amazon.in", "Amazon Pay")
    );

    private EmailSenderClassifier() {}

    public static SenderInfo classify(String fromHeader, String subject, String body) {
        String email = extractEmail(fromHeader);
        String domain = "";
        if (email != null && email.contains("@")) {
            domain = email.substring(email.indexOf('@') + 1).toLowerCase(Locale.ROOT);
        }
        String inst = matchDomain(domain);
        boolean verified = inst != null;
        if (inst == null) {
            inst = SmsPatterns.detectInstitution((subject != null ? subject : "") + " " + (body != null ? body : ""));
        }
        double score = verified ? 0.95 : (inst != null ? 0.68 : 0.40);
        return new SenderInfo(email, domain, inst, verified, score);
    }

    private static String matchDomain(String domain) {
        if (domain == null || domain.isBlank()) return null;
        for (var entry : DOMAIN_MAP.entrySet()) {
            String key = entry.getKey();
            if (domain.equals(key) || domain.endsWith("." + key)) {
                return entry.getValue();
            }
        }
        return null;
    }

    private static String extractEmail(String raw) {
        if (raw == null || raw.isBlank()) return null;
        Matcher bracket = EMAIL_BRACKET.matcher(raw);
        if (bracket.find()) {
            return bracket.group(1).toLowerCase(Locale.ROOT).trim();
        }
        Matcher plain = EMAIL_PLAIN.matcher(raw);
        if (plain.find()) {
            return plain.group(1).toLowerCase(Locale.ROOT).trim();
        }
        return null;
    }
}
