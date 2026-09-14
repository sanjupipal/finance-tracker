package com.financetracker.ai.ai.classifier;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

@Component
public class AiClassifier {
    private static final Pattern AMOUNT = Pattern.compile("(?:Rs\\.?|INR)\\s*([\\d,]+(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE);
    private final ObjectProvider<ChatModel> chatModel;

    public AiClassifier(ObjectProvider<ChatModel> chatModel) { this.chatModel = chatModel; }

    public String classifyType(String text) {
        String t = text.toLowerCase();
        if (t.contains("credit") || t.contains("salary") || t.contains("received")) return "INCOME";
        if (t.contains("sip") || t.contains("mutual fund")) return "INVESTMENT";
        if (t.contains("transfer")) return "TRANSFER";
        // AI fallback
        ChatModel model = chatModel.getIfAvailable();
        if (model != null) {
            try {
                String out = model.call("Classify as one word (INCOME, EXPENSE, INVESTMENT, TRANSFER, IGNORE): " + text);
                String word = out.trim().toUpperCase().split("\\s+")[0].replaceAll("[^A-Z]", "");
                if (word.matches("INCOME|EXPENSE|INVESTMENT|TRANSFER")) return word;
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
        ChatModel model = chatModel.getIfAvailable();
        if (model != null) {
            try {
                String out = model.call("Extract only the merchant name from this message, or UNKNOWN: " + text);
                if (out != null && !out.isBlank()) return out.trim().toUpperCase().substring(0, Math.min(100, out.trim().length()));
            } catch (Exception ignored) {}
        }
        return "UNKNOWN";
    }

    public Optional<String> aiParseToJson(String text) {
        ChatModel model = chatModel.getIfAvailable();
        if (model == null) return Optional.empty();
        try {
            return Optional.ofNullable(model.call("Extract {amount, type, merchant} as JSON from: " + text));
        } catch (Exception e) {
            return Optional.empty();
        }
    }
}
