package com.financetracker.ai.rules;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class RuleEngine {
    private static final Pattern OTP = Pattern.compile(
            "\\b(OTP|one time password|verification code|do not share.*code)\\b",
            Pattern.CASE_INSENSITIVE);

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
        if (type == null) type = "EXPENSE";

        String merchant = SmsPatterns.extractMerchant(text);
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

        LocalDateTime txDate = SmsPatterns.extractTxDate(text).orElse(null);
        String precision = txDate != null ? "DATE_ONLY" : "SOURCE_FALLBACK";
        String refId = SmsPatterns.extractReferenceId(text).orElse(null);
        String method = SmsPatterns.detectPaymentMethod(text);
        String subtype = SmsPatterns.detectSubtype(text);

        return Optional.of(new ParsedDraft(
                amount, merchant, type, accountHint, institution, accountType,
                txDate, precision, refId, method, subtype));
    }
}
