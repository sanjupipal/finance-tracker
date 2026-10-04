package com.financetracker.ai.ai.classifier;

import com.financetracker.ai.ai.llm.AssistantLlm;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

@Component
public class AiClassifier {
    private static final Pattern AMOUNT = Pattern.compile("(?:Rs\\.?|INR)\\s*([\\d,]+(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE);
    private final ObjectProvider<AssistantLlm> llm;

    public AiClassifier(ObjectProvider<AssistantLlm> llm) { this.llm = llm; }

    public String classifyType(String text) {
        String t = text.toLowerCase();
        if (t.contains("credit") || t.contains("salary") || t.contains("received")) return "INCOME";
        if (t.contains("sip") || t.contains("mutual fund")) return "INVESTMENT";
        if (t.contains("transfer")) return "TRANSFER";
        // AI fallback
        AssistantLlm model = llm.getIfAvailable();
        if (model != null && model.isAvailable()) {
            try {
                String out = model.chat("Classify as one word (INCOME, EXPENSE, INVESTMENT, TRANSFER, IGNORE): " + text);
                if (out != null) {
                    String word = out.trim().toUpperCase().split("\\s+")[0].replaceAll("[^A-Z]", "");
                    if (word.matches("INCOME|EXPENSE|INVESTMENT|TRANSFER")) return word;
                }
            } catch (Exception ignored) {}
        }
        return "EXPENSE";
    }

    public BigDecimal extractAmount(String text) {
        Matcher m = AMOUNT.matcher(text);
        if (m.find()) {
            try { return new BigDecimal(m.group(1).replace(",", "")); } catch (Exception ignored) {}
        }
        return null;
    }

    public String extractMerchant(String text) {
        Matcher m = Pattern.compile("to\\s+([A-Z ]{3,})\\s+(?:via|from|on)", Pattern.CASE_INSENSITIVE).matcher(text);
        if (m.find()) return m.group(1).trim().toUpperCase();
        // AI fallback
        AssistantLlm model = llm.getIfAvailable();
        if (model != null && model.isAvailable()) {
            try {
                String out = model.chat("Extract only the merchant name from this message, or UNKNOWN: " + text);
                if (out != null && !out.isBlank()) return out.trim().toUpperCase().substring(0, Math.min(100, out.trim().length()));
            } catch (Exception ignored) {}
        }
        return "UNKNOWN";
    }

    public Optional<String> aiParseToJson(String text) {
        AssistantLlm model = llm.getIfAvailable();
        if (model == null || !model.isAvailable()) return Optional.empty();
        try {
            String out = model.chat("Extract {amount, type, merchant} as JSON from: " + text);
            return Optional.ofNullable(out);
        } catch (Exception e) {
            return Optional.empty();
        }
    }
}
