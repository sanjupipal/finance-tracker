package com.financetracker.ai.ingestion;

import com.financetracker.ai.ai.rag.DocumentIndexingService;
import com.financetracker.ai.rules.SmsPatterns;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Extracts sanitized financial text and upcoming bill obligation hints
 * from bank/utility emails.
 */
@Component
public class EmailAlertAndBillParser {

    private static final Pattern DUE_AMOUNT = Pattern.compile(
            "(?:total\\s*(?:amount\\s*)?due|bill\\s*amount|amount\\s*payable|minimum\\s*due)\\s*[:\\-]?\\s*"
                    + "(?:Rs\\.?|INR|₹)\\s*([\\d,]+(?:\\.\\d{1,2})?)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern DUE_DATE = Pattern.compile(
            "(?:due\\s*date|pay\\s*by|payment\\s*due\\s*on)\\s*[:\\-]?\\s*"
                    + "(\\d{1,2}[-/](?:\\d{1,2}|[A-Za-z]{3})[-/]\\d{2,4})",
            Pattern.CASE_INSENSITIVE);
    private static final DateTimeFormatter[] DATE_FORMATS = {
        DateTimeFormatter.ofPattern("dd-MM-yyyy"),
        DateTimeFormatter.ofPattern("dd/MM/yyyy"),
        new DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("dd-MMM-yyyy").toFormatter(Locale.ENGLISH),
        new DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern("dd-MMM-yy").toFormatter(Locale.ENGLISH)
    };

    public record ExtractedBillHint(
            String name, String merchantPattern, BigDecimal amount, LocalDate dueDate) {}

    public String sanitizeEmailText(String subject, String from, String snippet, String body) {
        String combined = (subject != null ? "Subject: " + subject + "\n" : "")
                + (from != null ? "From: " + from + "\n" : "")
                + (body != null && !body.isBlank() ? body : (snippet != null ? snippet : ""));
        return DocumentIndexingService.sanitizeUntrustedText(combined);
    }

    public boolean isFinancialEmail(String subject, String cleanBody) {
        String lower = ((subject != null ? subject : "") + " " + cleanBody).toLowerCase(Locale.ROOT);
        if (lower.contains("otp") || lower.contains("verification code") || lower.contains("reset your password")) {
            return false;
        }
        return lower.contains("debited") || lower.contains("credited") || lower.contains("statement")
                || lower.contains("transaction") || lower.contains("payment") || lower.contains("bill due")
                || lower.contains("invoice") || lower.contains("refund") || lower.contains("upi")
                || SmsPatterns.extractAmount(cleanBody) != null;
    }

    public Optional<ExtractedBillHint> extractBillHint(String subject, String cleanBody) {
        Matcher amtM = DUE_AMOUNT.matcher(cleanBody);
        Matcher dateM = DUE_DATE.matcher(cleanBody);
        if (!amtM.find() || !dateM.find()) return Optional.empty();
        try {
            BigDecimal amt = new BigDecimal(amtM.group(1).replace(",", ""))
                    .setScale(2, RoundingMode.HALF_UP);
            LocalDate due = parseDate(dateM.group(1));
            if (amt.compareTo(BigDecimal.ZERO) <= 0 || due == null) return Optional.empty();
            String inst = SmsPatterns.detectInstitution(subject + " " + cleanBody);
            String name = (inst != null ? inst + " " : "")
                    + (subject != null && !subject.isBlank() ? subject.trim() : "Statement Bill");
            if (name.length() > 140) name = name.substring(0, 140);
            String pat = inst != null ? inst.toUpperCase(Locale.ROOT) : "BILL";
            return Optional.of(new ExtractedBillHint(name, pat, amt, due));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private static LocalDate parseDate(String raw) {
        String norm = raw.replace('/', '-').trim();
        for (DateTimeFormatter f : DATE_FORMATS) {
            try {
                return LocalDate.parse(norm, f);
            } catch (Exception ignored) { /* next */ }
        }
        return null;
    }
}
