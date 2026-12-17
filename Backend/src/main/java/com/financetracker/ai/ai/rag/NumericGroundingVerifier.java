package com.financetracker.ai.ai.rag;

import com.financetracker.ai.ai.rag.RagModels.DocCitation;
import com.financetracker.ai.ai.rag.RagModels.MetricItem;
import com.financetracker.ai.ai.rag.RagModels.TxCitation;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Verifies that LLM prose never introduces ungrounded currency figures or code snippets.
 * Falls back to deterministic server summary if any currency figure is unverified.
 */
@Slf4j
@Component
public class NumericGroundingVerifier {

    private static final Pattern CURRENCY_NUM = Pattern.compile(
            "(?:₹|Rs\\.?|INR|\\$|USD)\\s*([\\d,]+(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE);

    public String verifyOrFallback(
            String llmText,
            String deterministicFallback,
            List<MetricItem> metrics,
            List<TxCitation> txCitations,
            List<DocCitation> docCitations) {
        if (llmText == null || llmText.isBlank()) return deterministicFallback;
        String trimmed = llmText.trim();
        if (containsCode(trimmed)) {
            log.warn("Blocked code-like LLM response; using deterministic fallback.");
            return deterministicFallback;
        }

        Set<String> allowedNumbers = new HashSet<>();
        for (MetricItem m : metrics) collectNumericTokens(m.value(), allowedNumbers);
        for (TxCitation t : txCitations) collectNumericTokens(t.amount(), allowedNumbers);
        // Do not whitelist arbitrary numbers from untrusted document snippets directly
        collectNumericTokens(deterministicFallback, allowedNumbers);

        Matcher m = CURRENCY_NUM.matcher(trimmed);
        while (m.find()) {
            String normalized = normalizeNumber(m.group(1));
            if (!allowedNumbers.contains(normalized)) {
                log.warn("LLM invented ungrounded currency figure ₹{}; reverting to deterministic summary.", normalized);
                return deterministicFallback;
            }
        }
        return trimmed;
    }

    private static void collectNumericTokens(String text, Set<String> target) {
        if (text == null) return;
        Matcher any = Pattern.compile("([\\d,]+(?:\\.\\d{1,2})?)").matcher(text);
        while (any.find()) {
            String norm = normalizeNumber(any.group(1));
            if (!norm.isEmpty()) target.add(norm);
        }
    }

    private static String normalizeNumber(String raw) {
        String clean = raw.replace(",", "").trim();
        if (clean.endsWith(".00")) clean = clean.substring(0, clean.length() - 3);
        if (clean.endsWith(".0")) clean = clean.substring(0, clean.length() - 2);
        return clean;
    }

    private static boolean containsCode(String content) {
        String lower = content.toLowerCase(java.util.Locale.ROOT);
        return lower.contains("```")
                || lower.contains("public class ")
                || lower.contains("import java.")
                || lower.contains("select ")
                || lower.contains("<html")
                || lower.contains("<script");
    }
}
