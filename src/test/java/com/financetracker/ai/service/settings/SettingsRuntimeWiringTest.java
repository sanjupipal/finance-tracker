package com.financetracker.ai.service.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.financetracker.ai.ai.rag.DocumentIndexingService;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.service.AutoReferenceService;
import com.financetracker.ai.service.NetWorthService;
import com.financetracker.ai.service.settings.SettingsOverviewService.AccountPrefRequest;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class SettingsRuntimeWiringTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void dbProps(DynamicPropertyRegistry reg) {
        reg.add("spring.datasource.url", () -> "jdbc:sqlite:" + tempDir.resolve("wiring.db"));
        reg.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        reg.add("app.ai.provider", () -> "none");
    }

    @Autowired private SettingsOverviewService overviewService;
    @Autowired private SettingsPreferencesService prefService;
    @Autowired private NetWorthService netWorthService;
    @Autowired private DocumentIndexingService indexingService;
    @Autowired private AutoReferenceService autoReferenceService;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void accountIncludeInNetWorthAndRagToggleAndMerchantRulesToggleAffectRuntime() {
        // 1. Toggle includeInNetWorth off for an account and verify NetWorthService updates immediately
        String accId = UUID.randomUUID().toString();
        jdbc.update(
                "INSERT INTO accounts (id, name, institution, account_type, current_balance, include_in_net_worth, active) "
                        + "VALUES (?, 'HiddenVault', 'HDFC Bank', 'BANK', 50000.00, 1, 1)",
                accId);
        BigDecimal before = netWorthService.compute(null).totalAssets();
        overviewService.updateAccountPrefs(accId, new AccountPrefRequest(
                null, null, false, null, null, null, null, null, null));
        BigDecimal after = netWorthService.compute(null).totalAssets();
        assertEquals(0, before.subtract(new BigDecimal("50000.00")).compareTo(after));

        // 2. Disable ragDocIndexingEnabled and confirm indexing returns 0 chunks
        HouseholdPreference hp = prefService.getHouseholdPreferences();
        hp.setRagDocIndexingEnabled(false);
        prefService.updateHouseholdPreferences(hp);
        int chunks = indexingService.indexDocument("doc-skip-1", "HDFC Statement text for test", LocalDateTime.now(), null, null);
        assertEquals(0, chunks);

        // 3. Re-enable rag and disable merchant rules with fallback category N01
        hp.setRagDocIndexingEnabled(true);
        hp.setEnableMerchantRules(false);
        hp.setDefaultUnmatchedCategoryId("N01");
        prefService.updateHouseholdPreferences(hp);
        assertTrue(prefService.getHouseholdPreferences().isRagDocIndexingEnabled());
        var resolved = autoReferenceService.resolve("HDFC", "1111", "SAVINGS", "CompletelyUnknownVendor999");
        assertFalse(resolved.matchedExistingRule());
        assertEquals("N01", resolved.categoryId());
    }
}
