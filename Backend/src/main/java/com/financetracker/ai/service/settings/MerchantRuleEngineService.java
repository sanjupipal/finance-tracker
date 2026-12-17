package com.financetracker.ai.service.settings;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Category;
import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.domain.entity.MerchantRuleHistory;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.CategoryRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import com.financetracker.ai.repository.jpa.MerchantRuleHistoryRepository;
import com.financetracker.ai.repository.jpa.MerchantRuleRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Upgraded Merchant Rules engine: priority-ordered evaluation, safe regex bounds,
 * rule testing/impact preview, quality audit flagging noisy email fragments,
 * revision history/rollback, and historical backfill preview/apply.
 */
@Service
public class MerchantRuleEngineService {

    public record RichRuleDto(
            String id, String ruleName, String pattern, String matchType, String merchantName,
            String categoryId, String categoryName, String direction, String economicClass,
            String accountId, String cardId, String sourceScope, int priority, boolean active,
            BigDecimal confidence, long matchCount, String lastMatchedAt) {}

    public record RichRuleRequest(
            @Size(max = 120) String ruleName,
            @NotBlank @Size(max = 150) String pattern,
            @Size(max = 30) String matchType,
            @NotBlank @Size(max = 150) String merchantName,
            @NotBlank @Size(max = 50) String categoryId,
            @Size(max = 20) String direction,
            @Size(max = 40) String economicClass,
            @Size(max = 36) String accountId,
            @Size(max = 36) String cardId,
            @Size(max = 40) String sourceScope,
            Integer priority,
            Boolean active) {}

    public record RuleTestRequest(
            @NotBlank String pattern, String matchType, String categoryId, String ruleId) {}

    public record MatchedTxPreview(
            String id, String txDate, String merchant, BigDecimal amount,
            String currentCategoryId, String notes) {}

    public record RuleTestResult(
            int totalMatched, int wouldChangeCategory, List<String> conflictingRulePatterns,
            List<MatchedTxPreview> sampleMatches, boolean validPattern, String validationMessage) {}

    public record RuleQualityIssue(
            String ruleId, String pattern, String merchantName, String severity, String reason,
            String suggestedAction) {}

    private final MerchantRuleRepository ruleRepo;
    private final MerchantRuleHistoryRepository historyRepo;
    private final CategoryRepository categoryRepo;
    private final JpaTransactionRepository txRepo;

    public MerchantRuleEngineService(
            MerchantRuleRepository ruleRepo,
            MerchantRuleHistoryRepository historyRepo,
            CategoryRepository categoryRepo,
            JpaTransactionRepository txRepo) {
        this.ruleRepo = ruleRepo;
        this.historyRepo = historyRepo;
        this.categoryRepo = categoryRepo;
        this.txRepo = txRepo;
    }

    @Transactional(readOnly = true)
    public List<RichRuleDto> listRules() {
        Map<String, String> catNames = new HashMap<>();
        for (Category c : categoryRepo.findAll()) catNames.put(c.getId(), c.getName());
        return ruleRepo.findAll().stream()
                .sorted(Comparator.comparingInt(MerchantRule::getPriority)
                        .thenComparing(MerchantRule::getPattern, String.CASE_INSENSITIVE_ORDER))
                .map(r -> toDto(r, catNames.getOrDefault(r.getCategoryId(), r.getCategoryId())))
                .toList();
    }

    @Transactional
    public RichRuleDto create(RichRuleRequest req) {
        String matchType = normalizeMatchType(req.matchType());
        validatePattern(req.pattern(), matchType);
        Category cat = categoryRepo.findById(req.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Unknown category: " + req.categoryId()));
        MerchantRule r = new MerchantRule(
                UUID.randomUUID().toString(), req.pattern().trim(), req.merchantName().trim(), cat.getId());
        applyFields(r, req, matchType);
        MerchantRule saved = ruleRepo.save(r);
        saveHistory(saved, "Created rule");
        return toDto(saved, cat.getName());
    }

    @Transactional
    public RichRuleDto update(String id, RichRuleRequest req) {
        MerchantRule r = ruleRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant rule not found: " + id));
        String matchType = normalizeMatchType(req.matchType());
        validatePattern(req.pattern(), matchType);
        Category cat = categoryRepo.findById(req.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Unknown category: " + req.categoryId()));
        r.setPattern(req.pattern().trim());
        r.setMerchantName(req.merchantName().trim());
        r.setCategoryId(cat.getId());
        applyFields(r, req, matchType);
        r.setUpdatedAt(LocalDateTime.now());
        MerchantRule saved = ruleRepo.save(r);
        saveHistory(saved, "Updated rule");
        return toDto(saved, cat.getName());
    }

    @Transactional(readOnly = true)
    public RuleTestResult testRule(RuleTestRequest req) {
        String matchType = normalizeMatchType(req.matchType());
        try {
            validatePattern(req.pattern(), matchType);
        } catch (IllegalArgumentException bad) {
            return new RuleTestResult(0, 0, List.of(), List.of(), false, bad.getMessage());
        }

        List<MerchantRule> allRules = ruleRepo.findAll();
        List<String> conflicts = new ArrayList<>();
        String patUp = req.pattern().trim().toUpperCase(Locale.ROOT);
        for (MerchantRule other : allRules) {
            if (other.getId().equals(req.ruleId())) continue;
            String op = other.getPattern() != null ? other.getPattern().toUpperCase(Locale.ROOT) : "";
            if (!op.isEmpty() && (op.contains(patUp) || patUp.contains(op))) {
                conflicts.add(other.getPattern() + " -> " + other.getCategoryId());
            }
        }

        List<MatchedTxPreview> matches = new ArrayList<>();
        int wouldChange = 0;
        for (Transaction tx : txRepo.findAllByOwnerUserId(CurrentUser.requireUserId())) {
            String candidate = ((tx.getMerchant() != null ? tx.getMerchant() : "") + " "
                    + (tx.getNotes() != null ? tx.getNotes() : "")).trim();
            if (matchesPattern(req.pattern(), matchType, tx.getMerchant(), candidate)) {
                if (req.categoryId() != null && !req.categoryId().equals(tx.getCategoryId())) {
                    wouldChange++;
                }
                if (matches.size() < 25) {
                    matches.add(new MatchedTxPreview(
                            tx.getId(), tx.getTxDate() != null ? tx.getTxDate().toString() : "",
                            tx.getMerchant(), tx.getAmount(), tx.getCategoryId(), tx.getNotes()));
                }
            }
        }
        return new RuleTestResult(matches.size(), wouldChange, conflicts, matches, true, "Pattern is valid.");
    }

    @Transactional
    public int reapplyRuleToHistory(String id) {
        MerchantRule r = ruleRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant rule not found: " + id));
        int updated = 0;
        for (Transaction tx : txRepo.findAllByOwnerUserId(CurrentUser.requireUserId())) {
            String text = ((tx.getMerchant() != null ? tx.getMerchant() : "") + " "
                    + (tx.getNotes() != null ? tx.getNotes() : "")).trim();
            if (matchesPattern(r.getPattern(), r.getMatchType(), tx.getMerchant(), text)) {
                tx.setCategoryId(r.getCategoryId());
                if (r.getEconomicClass() != null && !"UNKNOWN".equals(r.getEconomicClass())) {
                    tx.setEconomicClass(r.getEconomicClass());
                }
                txRepo.save(tx);
                updated++;
            }
        }
        r.setMatchCount(r.getMatchCount() + updated);
        r.setLastMatchedAt(LocalDateTime.now());
        ruleRepo.save(r);
        saveHistory(r, "Reapplied rule to " + updated + " historical transaction(s)");
        return updated;
    }

    @Transactional(readOnly = true)
    public List<RuleQualityIssue> auditRulesQuality() {
        return MerchantRuleMatcher.auditQuality(ruleRepo.findAll());
    }

    @Transactional(readOnly = true)
    public List<MerchantRuleHistory> history(String ruleId) {
        return historyRepo.findByRuleIdOrderByVersionNumberDesc(ruleId);
    }

    @Transactional
    public RichRuleDto rollback(String ruleId, String historyId) {
        MerchantRule rule = ruleRepo.findById(ruleId)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant rule not found: " + ruleId));
        MerchantRuleHistory hist = historyRepo.findById(historyId)
                .orElseThrow(() -> new ResourceNotFoundException("History entry not found: " + historyId));
        if (!ruleId.equals(hist.getRuleId())) {
            throw new IllegalArgumentException("History snapshot does not belong to target rule.");
        }
        rule.setPattern(hist.getPattern());
        rule.setMatchType(hist.getMatchType());
        rule.setMerchantName(hist.getMerchantName());
        rule.setCategoryId(hist.getCategoryId());
        rule.setEconomicClass(hist.getEconomicClass());
        rule.setPriority(hist.getPriority());
        rule.setActive(hist.isActive());
        rule.setUpdatedAt(LocalDateTime.now());
        MerchantRule saved = ruleRepo.save(rule);
        saveHistory(saved, "Rolled back to version " + hist.getVersionNumber());
        return toDto(saved, saved.getCategoryId());
    }

    public static boolean matchesPattern(String pattern, String matchType, String merchant, String fullText) {
        return MerchantRuleMatcher.matchesPattern(pattern, matchType, merchant, fullText);
    }

    public static void validatePattern(String pattern, String matchType) {
        MerchantRuleMatcher.validatePattern(pattern, matchType);
    }

    private void applyFields(MerchantRule r, RichRuleRequest req, String matchType) {
        r.setRuleName(req.ruleName() != null ? req.ruleName().trim() : req.merchantName().trim());
        r.setMatchType(matchType);
        r.setDirection(req.direction());
        r.setEconomicClass(req.economicClass() != null ? req.economicClass().toUpperCase(Locale.ROOT) : "EXPENSE");
        r.setAccountId(req.accountId());
        r.setCardId(req.cardId());
        r.setSourceScope(req.sourceScope() != null ? req.sourceScope() : "ALL");
        r.setPriority(req.priority() != null ? Math.max(1, Math.min(1000, req.priority())) : 50);
        r.setActive(req.active() == null || req.active());
    }

    private void saveHistory(MerchantRule r, String summary) {
        int nextVer = historyRepo.findByRuleIdOrderByVersionNumberDesc(r.getId()).size() + 1;
        MerchantRuleHistory h = new MerchantRuleHistory();
        h.setId(UUID.randomUUID().toString());
        h.setRuleId(r.getId());
        h.setVersionNumber(nextVer);
        h.setPattern(r.getPattern());
        h.setMatchType(r.getMatchType());
        h.setMerchantName(r.getMerchantName());
        h.setCategoryId(r.getCategoryId());
        h.setEconomicClass(r.getEconomicClass());
        h.setPriority(r.getPriority());
        h.setActive(r.isActive());
        h.setChangeSummary(summary);
        historyRepo.save(h);
    }

    private static String normalizeMatchType(String mt) {
        return MerchantRuleMatcher.normalizeMatchType(mt);
    }

    private static RichRuleDto toDto(MerchantRule r, String catName) {
        return new RichRuleDto(
                r.getId(), r.getRuleName(), r.getPattern(), r.getMatchType(), r.getMerchantName(),
                r.getCategoryId(), catName, r.getDirection(), r.getEconomicClass(),
                r.getAccountId(), r.getCardId(), r.getSourceScope(), r.getPriority(), r.isActive(),
                r.getConfidence(), r.getMatchCount(),
                r.getLastMatchedAt() != null ? r.getLastMatchedAt().toString() : null);
    }
}
