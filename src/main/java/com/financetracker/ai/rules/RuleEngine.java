package com.financetracker.ai.rules;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class RuleEngine {
    private static final Pattern OTP = Pattern.compile("\\b(OTP|one time password|verification code)\\b", Pattern.CASE_INSENSITIVE);

    public boolean shouldIgnore(String text) {
        if (text == null || text.isBlank()) return true;
        return OTP.matcher(text).find();
    }

    public Optional<ParsedDraft> parse(String text) {
        if (shouldIgnore(text)) return Optional.empty();

        BigDecimal amount = SmsPatterns.extractAmount(text);
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            return Optional.empty();
        }

        String type = SmsPatterns.classifyType(text);
        if (type == null) {
            type = "EXPENSE"; // default fallback for financial alerts
        }

        String merchant = SmsPatterns.extractMerchant(text);

        // Determine account hint, institution, and account type
        String accountHint = null;
        String institution = SmsPatterns.detectInstitution(text);
        String accountType = "BANK";

        Optional<String> cardHint = SmsPatterns.extractCardHint(text);
        if (cardHint.isPresent()) {
            accountHint = cardHint.get();
            accountType = "CREDIT_CARD";
        } else {
            Optional<String> acctHint = SmsPatterns.extractAccountHint(text);
            if (acctHint.isPresent()) {
                accountHint = acctHint.get();
                accountType = "BANK";
            }
        }

        if (institution == null) {
            String wallet = SmsPatterns.detectWallet(text);
            if (wallet != null) {
                institution = wallet;
                accountType = "WALLET";
            }
        }

        return Optional.of(new ParsedDraft(amount, merchant, type, accountHint, institution, accountType));
    }
}
