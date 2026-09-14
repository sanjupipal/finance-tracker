package com.financetracker.ai.rules;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class RuleEngine {
    private static final Pattern AMOUNT = Pattern.compile("(?:Rs\\.?|INR)\\s*([\\d,]+(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE);
    private static final Pattern OTP = Pattern.compile("\\bOTP\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern CREDIT = Pattern.compile("credit", Pattern.CASE_INSENSITIVE);

    public boolean shouldIgnore(String text) {
        return OTP.matcher(text).find();
    }

    public Optional<ParsedDraft> parse(String text) {
        if (shouldIgnore(text)) return Optional.empty();
        Matcher m = AMOUNT.matcher(text.replace(",", ""));
        if (!m.find()) { Matcher m2 = AMOUNT.matcher(text); if (!m2.find()) return Optional.empty(); m = m2; }
        BigDecimal amount;
        try { amount = new BigDecimal(m.group(1).replace(",", "")); } catch (Exception e) { return Optional.empty(); }
        String type = CREDIT.matcher(text).find() ? "INCOME" : "EXPENSE";
        return Optional.of(new ParsedDraft(amount, extractMerchant(text), type));
    }

    private String extractMerchant(String text) {
        Matcher m = Pattern.compile("to\\s+([A-Z ]{3,})\\s+via", Pattern.CASE_INSENSITIVE).matcher(text);
        if (m.find()) return m.group(1).trim();
        return "UNKNOWN";
    }
}
