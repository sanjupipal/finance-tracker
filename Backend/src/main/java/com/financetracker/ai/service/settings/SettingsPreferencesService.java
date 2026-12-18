package com.financetracker.ai.service.settings;

import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import com.financetracker.ai.service.SecurityAuditService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Persists validated household automation/budget/AI/privacy preferences (personal settings live in service.me). */
@Service
public class SettingsPreferencesService {

    private static final String DEFAULT_ID = "DEFAULT";

    private final HouseholdPreferenceRepository householdRepo;
    private final SecurityAuditService audit;
    private final int serverMaxUploadMb;

    public SettingsPreferencesService(
            HouseholdPreferenceRepository householdRepo,
            SecurityAuditService audit,
            @Value("${app.statement.max-file-bytes:15728640}") long maxBytes) {
        this.householdRepo = householdRepo;
        this.audit = audit;
        this.serverMaxUploadMb = Math.max(1, (int) (maxBytes / (1024L * 1024L)));
    }

    @Transactional
    public HouseholdPreference getHouseholdPreferences() {
        return householdRepo.findById(DEFAULT_ID).orElseGet(() -> householdRepo.save(new HouseholdPreference()));
    }

    @Transactional
    public HouseholdPreference updateHouseholdPreferences(HouseholdPreference req) {
        int splitTotal = req.getNeedsPct() + req.getWantsPct() + req.getInvestmentsPct();
        if (splitTotal != 100) {
            throw new IllegalArgumentException(
                    "Needs + Wants + Investments budget percentages must sum to 100% (got " + splitTotal + "%).");
        }
        if (req.getStmtMaxUploadMb() < 1 || req.getStmtMaxUploadMb() > serverMaxUploadMb) {
            throw new IllegalArgumentException(
                    "Statement upload limit must be between 1 MB and server maximum (" + serverMaxUploadMb + " MB).");
        }
        if (req.getDefaultHouseholdMonthlyBudget() == null
                || req.getDefaultHouseholdMonthlyBudget().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Default monthly budget cannot be negative.");
        }
        HouseholdPreference existing = getHouseholdPreferences();
        req.setId(DEFAULT_ID);
        req.setRagResultLimit(Math.max(1, Math.min(20, req.getRagResultLimit())));
        req.setAiTimeoutSeconds(Math.max(5, Math.min(120, req.getAiTimeoutSeconds())));
        req.setAiMaxResponseTokens(Math.max(100, Math.min(4000, req.getAiMaxResponseTokens())));
        req.setBudgetResetDay(Math.max(1, Math.min(28, req.getBudgetResetDay())));
        req.setGmailSyncFrequencyMinutes(Math.max(5, Math.min(1440, req.getGmailSyncFrequencyMinutes())));
        req.setLastBackupAt(existing.getLastBackupAt());
        req.setLastBackupChecksum(existing.getLastBackupChecksum());
        req.setUpdatedAt(LocalDateTime.now());
        HouseholdPreference saved = householdRepo.save(req);
        audit.record("SETTINGS_HOUSEHOLD_UPDATED", "HOUSEHOLD", "HOUSEHOLD_PREFERENCES", DEFAULT_ID,
                "SUCCESS", "Updated automation/budget/AI/privacy settings");
        return saved;
    }
}
