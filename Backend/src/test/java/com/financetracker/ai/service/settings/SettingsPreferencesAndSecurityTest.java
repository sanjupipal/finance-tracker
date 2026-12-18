package com.financetracker.ai.service.settings;
import com.financetracker.ai.test.support.OwnedDataTestSupport;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.dto.me.NotificationPreferenceDto;
import com.financetracker.ai.dto.me.NotificationPreferencePatch;
import com.financetracker.ai.dto.me.PreferencesDto;
import com.financetracker.ai.dto.me.PreferencesPatch;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.service.me.MeNotificationService;
import com.financetracker.ai.service.me.MePreferencesService;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = {
        "app.ai.provider=none",
        "app.token-encryption.key=unit-test-token-key-material-32chars!",
        "app.document-password.key=unit-test-doc-key-material-32chars!!!"
})
class SettingsPreferencesAndSecurityTest extends OwnedDataTestSupport {

    @Autowired private SettingsPreferencesService prefService;
    @Autowired private BackupAndDiagnosticsService backupDiag;
    @Autowired private SettingsOverviewService overviewService;
    @Autowired private MePreferencesService mePreferences;
    @Autowired private MeNotificationService meNotifications;

    @Test
    void updatesAndResetsPersonalPreferencesAndValidatesBudgetAndUploadBounds() {
        PreferencesDto saved = mePreferences.patch(testUserId, new PreferencesPatch(
                null, null, null, null, null, null, null, "USD", null, null, null, null, null, null, null,
                "dark", "compact", null, null, null, null, true, null));
        assertEquals("USD", saved.defaultCurrency());
        assertEquals("dark", saved.theme());
        assertEquals("compact", saved.layoutDensity());
        assertTrue(saved.reducedMotion());

        PreferencesDto reset = mePreferences.reset(testUserId);
        assertEquals("system", reset.theme());
        assertEquals("INR", reset.defaultCurrency());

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
    void listsAndUpdatesPersonalNotificationRulesSafely() {
        List<NotificationPreferenceDto> list = meNotifications.list(testUserId);
        assertTrue(list.size() >= 10, "Flyway V20 must seed default notification rules");
        NotificationPreferenceDto first = list.get(0);
        NotificationPreferenceDto updated = meNotifications.update(testUserId, first.alertKey(),
                new NotificationPreferencePatch(false, null, "DAILY", true, false, "22:00", "07:00"));
        assertFalse(updated.enabled());
        assertEquals("DAILY", updated.frequency());
        assertEquals("22:00", updated.quietHoursStart());

        assertThrows(ApiException.class, () -> meNotifications.update(testUserId, "NO_SUCH_ALERT",
                new NotificationPreferencePatch(true, null, null, null, null, null, null)));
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
