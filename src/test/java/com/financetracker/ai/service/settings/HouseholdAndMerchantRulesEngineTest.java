package com.financetracker.ai.service.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.financetracker.ai.domain.entity.MerchantRuleHistory;
import com.financetracker.ai.service.settings.HouseholdMemberSettingsService.UpsertMemberRequest;
import com.financetracker.ai.service.settings.MerchantRuleEngineService.RichRuleRequest;
import com.financetracker.ai.service.settings.MerchantRuleEngineService.RuleTestRequest;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class HouseholdAndMerchantRulesEngineTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void dbProps(DynamicPropertyRegistry reg) {
        reg.add("spring.datasource.url", () -> "jdbc:sqlite:" + tempDir.resolve("rules.db"));
        reg.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        reg.add("app.ai.provider", () -> "none");
    }

    @Autowired private HouseholdMemberSettingsService memberService;
    @Autowired private MerchantRuleEngineService ruleEngine;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void householdIncomeNormalizationWarningsArchiveRestoreAndDependencyCheck() {
        var lowMember = memberService.create(new UpsertMemberRequest(
                "Sa", new BigDecimal("12.00"), "CHILD", "SALARIED", "MONTHLY",
                BigDecimal.ZERO, "STUDENT", false, "Low value check"));
        assertTrue(lowMember.qualityWarnings().stream()
                        .anyMatch(w -> w.toLowerCase(Locale.ROOT).contains("suspicious")),
                "Must flag suspicious ₹12 income without mutating it");
        assertEquals(new BigDecimal("12.00"), lowMember.monthlyIncome());

        var annual = memberService.create(new UpsertMemberRequest(
                "AnnualEarner", new BigDecimal("1200000.00"), "PRIMARY", "SALARIED", "ANNUAL",
                new BigDecimal("60"), "EMPLOYED", true, null));
        assertEquals(new BigDecimal("100000.00"), annual.normalizedMonthlyIncome());

        var archived = memberService.archive(annual.id());
        assertFalse(archived.active());
        var restored = memberService.restore(annual.id());
        assertTrue(restored.active());

        // Create transaction linked to lowMember and verify dependency-checked delete blocks
        jdbc.update(
                "INSERT INTO transactions (id, tx_date, amount, type, merchant, category_id, person_id, account_id, source, status) "
                        + "VALUES (?, '2026-04-01T10:00:00', 500.00, 'EXPENSE', 'MetroMart', 'W02', ?, 'A01', 'MANUAL', 'CONFIRMED')",
                UUID.randomUUID().toString(), lowMember.id());
        assertThrows(IllegalStateException.class, () -> memberService.deleteWithDependencyCheck(lowMember.id()));
        memberService.deleteWithDependencyCheck(annual.id());
    }

    @Test
    void merchantRuleTesterQualityAuditVersioningRollbackAndReapplyWork() {
        // Seed noisy sentence-fragment rules resembling real email alert pollution
        ruleEngine.create(new RichRuleRequest(
                "Noise1", "INFORM YOU THAT RS", "CONTAINS", "NoiseMerchant", "W02",
                "OUTFLOW", "EXPENSE", null, null, "GMAIL", 50, true));
        ruleEngine.create(new RichRuleRequest(
                "Noise2", "MEMBERS LIKE YOU IN THE LAST M", "CONTAINS", "NoiseMerchant2", "W02",
                "OUTFLOW", "EXPENSE", null, null, "GMAIL", 50, true));

        var issues = ruleEngine.auditRulesQuality();
        assertTrue(issues.stream().anyMatch(i -> i.pattern().contains("INFORM YOU THAT RS")));
        assertTrue(issues.stream().anyMatch(i -> i.pattern().contains("MEMBERS LIKE YOU IN THE LAST M")));

        // Regex safety & exact matching
        assertThrows(IllegalArgumentException.class,
                () -> MerchantRuleMatcher.validatePattern("^" + "a".repeat(120), "REGEX"));
        assertTrue(MerchantRuleMatcher.matchesPattern("Swiggy", "EXACT", "Swiggy", "Swiggy order"));
        assertFalse(MerchantRuleMatcher.matchesPattern("Swiggy", "EXACT", "Swiggy Instamart", "Swiggy Instamart"));

        String txId = UUID.randomUUID().toString();
        jdbc.update(
                "INSERT INTO transactions (id, tx_date, amount, type, merchant, category_id, person_id, account_id, source, status, notes) "
                        + "VALUES (?, '2026-04-02T12:00:00', 450.00, 'EXPENSE', 'BIGBASKET ORDER', 'W02', 'P01', 'A01', 'MANUAL', 'CONFIRMED', 'Groceries')",
                txId);

        var created = ruleEngine.create(new RichRuleRequest(
                "BigBasket Rule", "^BIGBASKET.*", "REGEX", "BigBasket", "N01",
                "OUTFLOW", "EXPENSE", null, null, "ALL", 10, true));
        var updated = ruleEngine.update(created.id(), new RichRuleRequest(
                "BigBasket Rule v2", "BIGBASKET", "STARTS_WITH", "BigBasket India", "W01",
                "OUTFLOW", "EXPENSE", null, null, "ALL", 5, true));
        assertEquals("STARTS_WITH", updated.matchType());

        List<MerchantRuleHistory> hist = ruleEngine.history(created.id());
        assertEquals(2, hist.size());
        MerchantRuleHistory v1 = hist.stream().filter(h -> h.getVersionNumber() == 1).findFirst().orElseThrow();
        var rolled = ruleEngine.rollback(created.id(), v1.getId());
        assertEquals("REGEX", rolled.matchType());
        assertEquals("N01", rolled.categoryId());

        var testRes = ruleEngine.testRule(new RuleTestRequest("^BIGBASKET.*", "REGEX", "N01", null));
        assertTrue(testRes.validPattern());
        assertTrue(testRes.totalMatched() >= 1);
        int applied = ruleEngine.reapplyRuleToHistory(created.id());
        assertTrue(applied >= 1);
        String newCat = jdbc.queryForObject("SELECT category_id FROM transactions WHERE id=?", String.class, txId);
        assertEquals("N01", newCat);
    }
}
