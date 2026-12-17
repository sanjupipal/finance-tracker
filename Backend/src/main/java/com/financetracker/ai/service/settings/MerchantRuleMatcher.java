package com.financetracker.ai.service.settings;

import com.financetracker.ai.domain.entity.MerchantRule;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

/**
 * Pure deterministic pattern evaluation, safe regex bounds, and quality auditing
 * for Merchant Rules. Kept separate from persistence orchestration to respect Checkstyle length limits.
 */
public final class MerchantRuleMatcher {

    private static final Set<String> VALID_MATCH_TYPES =
            Set.of("EXACT", "CONTAINS", "STARTS_WITH", "ENDS_WITH", "REGEX");
    private static final Pattern SENTENCE_FRAGMENT_WORDS = Pattern.compile(
            "(?i)\\b(INFORM YOU THAT|MEMBERS LIKE YOU|YOUR LIT CREDIT|DEAR CUSTOMER|LAST MONTH|TERMS AND CONDITIONS|DO NOT REPLY)\\b");

    private MerchantRuleMatcher() {}

    public static String normalizeMatchType(String mt) {
        if (mt == null || mt.isBlank()) return "CONTAINS";
        String up = mt.trim().toUpperCase(Locale.ROOT);
        return VALID_MATCH_TYPES.contains(up) ? up : "CONTAINS";
    }

    public static void validatePattern(String pattern, String matchType) {
        if (pattern == null || pattern.isBlank()) {
            throw new IllegalArgumentException("Pattern is required.");
        }
        if ("REGEX".equals(normalizeMatchType(matchType))) {
            if (pattern.length() > 100) {
                throw new IllegalArgumentException("Regex pattern exceeds 100-char limit.");
            }
            try {
                Pattern.compile(pattern);
            } catch (PatternSyntaxException ex) {
                throw new IllegalArgumentException("Invalid regular expression syntax.");
            }
        }
    }

    public static boolean matchesPattern(String pattern, String matchType, String merchant, String fullText) {
        if (pattern == null || pattern.isBlank()) return false;
        String target = ((merchant != null ? merchant : "") + " " + (fullText != null ? fullText : "")).trim();
        if (target.isBlank()) return false;
        String p = pattern.trim();
        return switch (normalizeMatchType(matchType)) {
            case "EXACT" -> merchant != null && merchant.trim().equalsIgnoreCase(p);
            case "STARTS_WITH" -> merchant != null && merchant.trim().toLowerCase(Locale.ROOT)
                    .startsWith(p.toLowerCase(Locale.ROOT));
            case "ENDS_WITH" -> merchant != null && merchant.trim().toLowerCase(Locale.ROOT)
                    .endsWith(p.toLowerCase(Locale.ROOT));
            case "REGEX" -> safeRegexMatch(p, target);
            default -> target.toUpperCase(Locale.ROOT).contains(p.toUpperCase(Locale.ROOT));
        };
    }

    private static boolean safeRegexMatch(String regex, String target) {
        try {
            String bounded = target.length() > 300 ? target.substring(0, 300) : target;
            return Pattern.compile(regex, Pattern.CASE_INSENSITIVE).matcher(bounded).find();
        } catch (Exception ex) {
            return false;
        }
    }

    public static List<MerchantRuleEngineService.RuleQualityIssue> auditQuality(List<MerchantRule> all) {
        List<MerchantRuleEngineService.RuleQualityIssue> issues = new ArrayList<>();
        Map<String, List<MerchantRule>> byNormalizedPattern = new HashMap<>();

        for (MerchantRule r : all) {
            String pat = r.getPattern() != null ? r.getPattern().trim() : "";
            String up = pat.toUpperCase(Locale.ROOT);
            byNormalizedPattern.computeIfAbsent(up, k -> new ArrayList<>()).add(r);

            if (pat.length() < 3) {
                issues.add(new MerchantRuleEngineService.RuleQualityIssue(
                        r.getId(), pat, r.getMerchantName(), "HIGH",
                        "Overly generic pattern (< 3 characters) causes false matches.",
                        "Widen pattern or disable rule."));
            }
            if (SENTENCE_FRAGMENT_WORDS.matcher(pat).find()
                    || (pat.length() > 35 && pat.split("\\s+").length >= 4)) {
                issues.add(new MerchantRuleEngineService.RuleQualityIssue(
                        r.getId(), pat, r.getMerchantName(), "HIGH",
                        "Looks like an email/SMS boilerplate sentence fragment rather than a merchant name.",
                        "Archive or replace with canonical merchant token."));
            }
            if ("REGEX".equalsIgnoreCase(r.getMatchType())) {
                try {
                    Pattern.compile(pat);
                } catch (PatternSyntaxException ex) {
                    issues.add(new MerchantRuleEngineService.RuleQualityIssue(
                            r.getId(), pat, r.getMerchantName(), "HIGH",
                            "Invalid regular expression syntax.", "Fix regex or switch to CONTAINS."));
                }
            }
            if ("TRF01".equals(r.getCategoryId()) && "EXPENSE".equalsIgnoreCase(r.getEconomicClass())) {
                issues.add(new MerchantRuleEngineService.RuleQualityIssue(
                        r.getId(), pat, r.getMerchantName(), "MEDIUM",
                        "Transfer category paired with EXPENSE economic class.",
                        "Set Economic Class to INTERNAL_TRANSFER or CREDIT_CARD_PAYMENT."));
            }
        }

        for (var entry : byNormalizedPattern.entrySet()) {
            if (entry.getValue().size() > 1) {
                for (MerchantRule dup : entry.getValue()) {
                    issues.add(new MerchantRuleEngineService.RuleQualityIssue(
                            dup.getId(), dup.getPattern(), dup.getMerchantName(), "MEDIUM",
                            "Duplicate pattern across " + entry.getValue().size() + " rules.",
                            "Consolidate duplicate rules or refine priority."));
                }
            }
        }
        return issues;
    }
}
