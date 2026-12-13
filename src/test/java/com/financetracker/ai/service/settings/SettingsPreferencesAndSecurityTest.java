package com.financetracker.ai.service.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.domain.entity.NotificationPreference;
import com.financetracker.ai.domain.entity.UserPreference;
import com.financetracker.ai.service.settings.SettingsPreferencesService.UpdateNotificationRequest;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class SettingsPreferencesAndSecurityTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void dbProps(DynamicPropertyRegistry reg) {
        reg.add("spring.datasource.url", () -> "jdbc:sqlite:" + tempDir.resolve("prefs.db"));
        reg.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        reg.add("app.ai.provider", () -> "none");
        reg.add("app.token-encryption.key", () -> "unit-test-token-key-material-32chars!");
        reg.add("app.document-password.key", () -> "unit-test-doc-key-material-32chars!!!");
    }

    @Autowired private SettingsPreferencesService prefService;
    @Autowired private BackupAndDiagnosticsService backupDiag;
    @Autowired private SettingsOverviewService overviewService;

    @Test
    void updatesAndResetsUserPreferencesAndValidatesBudgetAndUploadBounds() {
        UserPreference req = new UserPreference();
        req.setDisplayName("Sanju Dev");
        req.setTheme("dark");
        req.setLayoutDensity("compact");
        req.setDefaultCurrency("USD");
        req.setReducedMotion(true);
        UserPreference saved = prefService.updateUserPreferences(req);
        assertEquals("Sanju Dev", saved.getDisplayName());
        assertEquals("dark", saved.getTheme());
        assertEquals("compact", saved.getLayoutDensity());
        assertTrue(saved.isReducedMotion());

        UserPreference reset = prefService.resetUserPreferences();
        assertEquals("system", reset.getTheme());
        assertEquals("INR", reset.getDefaultCurrency());

        HouseholdPreference badBudget = prefService.getHouseholdPreferences();
        badBudget.setNeedsPct(60);
        badBudget.setWantsPct(30);
        badBudget.setInvestmentsPct(20);
        assertThrows(IllegalArgumentException.class, () -> prefService.updateHouseholdPreferences(badBudget));

        HouseholdPreference badUpload = prefService.getHouseholdPreferences();
        badUpload.setNeedsPct(50);
        badUpload.setStmtMaxUploadMb(500);
        assertThrows(IllegalArgumentException.class, () -> prefService.updateHouseholdPreferences(badUpload));
    }

    @Test
    void listsAndUpdatesNotificationRulesSafely() {
        List<NotificationPreference> list = prefService.listNotifications();
        assertTrue(list.size() >= 10, "Flyway V20 must seed default notification rules");
        NotificationPreference first = list.get(0);
        NotificationPreference updated = prefService.updateNotification(
                first.getAlertKey(),
                new UpdateNotificationRequest(false, BigDecimal.valueOf(85), "DAILY", true, false, "22:00", "07:00"));
        assertFalse(updated.isEnabled());
        assertEquals("DAILY", updated.getFrequency());
        assertEquals("22:00", updated.getQuietHoursStart());

        assertThrows(IllegalArgumentException.class, () -> prefService.updateNotification(
                first.getAlertKey(),
                new UpdateNotificationRequest(null, BigDecimal.valueOf(-5), null, null, null, null, null)));
    }

    @Test
    void exportsManifestedBackupPreviewsDryRunAndSanitizesDiagnostics() {
        Map<String, Object> exported = backupDiag.exportWithManifest(List.of("transactions", "rules"));
        assertTrue(exported.containsKey("manifest"));
        @SuppressWarnings("unchecked")
        Map<String, Object> manifest = (Map<String, Object>) exported.get("manifest");
        assertNotNull(manifest.get("checksumSha256"));
        assertEquals("V20", manifest.get("schemaVersion"));
        assertFalse(exported.containsKey("mailboxTokens"));

        var preview = backupDiag.dryRunRestore(exported);
        assertTrue(preview.valid());

        var badPreview = backupDiag.dryRunRestore(Map.of("manifest", Map.of("schemaVersion", "V999")));
        assertFalse(badPreview.valid());
        assertFalse(badPreview.errors().isEmpty());

        Map<String, Object> diag = backupDiag.sanitizedDiagnostics();
        String diagStr = diag.toString();
        assertFalse(diagStr.contains("unit-test-token-key-material"));
        assertFalse(diagStr.contains("unit-test-doc-key-material"));
        assertEquals(true, diag.get("oauthKeyConfigured"));
        assertEquals(true, diag.get("pdfVaultKeyConfigured"));
        assertFalse(overviewService.overview().isEmpty());
        assertThrows(IllegalArgumentException.class, () -> backupDiag.purgeOldEmailAttachments(7));
    }
}
