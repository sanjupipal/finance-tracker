package com.financetracker.ai.service.settings;

import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.domain.entity.NotificationPreference;
import com.financetracker.ai.domain.entity.UserPreference;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import com.financetracker.ai.repository.jpa.NotificationPreferenceRepository;
import com.financetracker.ai.repository.jpa.UserPreferenceRepository;
import com.financetracker.ai.service.SecurityAuditService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Persists validated user profile/regional/appearance, household automation/budget/AI/privacy, and alert prefs. */
@Service
public class SettingsPreferencesService {

    private static final String DEFAULT_ID = "DEFAULT";
    private static final Set<String> THEMES = Set.of("light", "dark", "system");
    private static final Set<String> DENSITIES = Set.of("comfortable", "compact");

    public record UpdateNotificationRequest(
            Boolean enabled,
            BigDecimal thresholdValue,
            String frequency,
            Boolean inAppEnabled,
            Boolean emailEnabled,
            String quietHoursStart,
            String quietHoursEnd) {}

    private final UserPreferenceRepository userRepo;
    private final HouseholdPreferenceRepository householdRepo;
    private final NotificationPreferenceRepository notifRepo;
    private final SecurityAuditService audit;
    private final int serverMaxUploadMb;

    public SettingsPreferencesService(
            UserPreferenceRepository userRepo,
            HouseholdPreferenceRepository householdRepo,
            NotificationPreferenceRepository notifRepo,
            SecurityAuditService audit,
            @Value("${app.statement.max-file-bytes:15728640}") long maxBytes) {
        this.userRepo = userRepo;
        this.householdRepo = householdRepo;
        this.notifRepo = notifRepo;
        this.audit = audit;
        this.serverMaxUploadMb = Math.max(1, (int) (maxBytes / (1024L * 1024L)));
    }

    @Transactional
    public UserPreference getUserPreferences() {
        return userRepo.findById(DEFAULT_ID).orElseGet(() -> userRepo.save(new UserPreference()));
    }

    @Transactional
    public UserPreference updateUserPreferences(UserPreference req) {
        UserPreference current = getUserPreferences();
        if (req.getDisplayName() != null && !req.getDisplayName().isBlank()) {
            current.setDisplayName(req.getDisplayName().trim());
        }
        current.setEmail(req.getEmail());
        current.setAvatarUrl(req.getAvatarUrl());
        if (req.getLanguage() != null) current.setLanguage(req.getLanguage().trim());
        if (req.getCountry() != null) current.setCountry(req.getCountry().trim().toUpperCase(Locale.ROOT));
        current.setState(req.getState());
        if (req.getTimezone() != null) current.setTimezone(req.getTimezone().trim());
        if (req.getDateFormat() != null) current.setDateFormat(req.getDateFormat().trim());
        if (req.getTimeFormat() != null) current.setTimeFormat(req.getTimeFormat().trim());
        if (req.getFirstDayOfWeek() != null) current.setFirstDayOfWeek(req.getFirstDayOfWeek().trim());
        if (req.getDefaultCurrency() != null && req.getDefaultCurrency().trim().length() == 3) {
            current.setDefaultCurrency(req.getDefaultCurrency().trim().toUpperCase(Locale.ROOT));
        }
        if (req.getCurrencyDisplayStyle() != null) current.setCurrencyDisplayStyle(req.getCurrencyDisplayStyle());
        current.setDecimalPrecision(Math.max(0, Math.min(4, req.getDecimalPrecision())));
        current.setIndianNumberGrouping(req.isIndianNumberGrouping());
        current.setFinancialYearStartMonth(Math.max(1, Math.min(12, req.getFinancialYearStartMonth())));
        current.setMonthlyReportingStartDay(Math.max(1, Math.min(28, req.getMonthlyReportingStartDay())));
        if (req.getDefaultTxDateRange() != null) current.setDefaultTxDateRange(req.getDefaultTxDateRange());
        if (req.getDefaultDashboardPeriod() != null) current.setDefaultDashboardPeriod(req.getDefaultDashboardPeriod());

        String theme = req.getTheme() != null ? req.getTheme().toLowerCase(Locale.ROOT) : "system";
        current.setTheme(THEMES.contains(theme) ? theme : "system");
        String density = req.getLayoutDensity() != null ? req.getLayoutDensity().toLowerCase(Locale.ROOT) : "comfortable";
        current.setLayoutDensity(DENSITIES.contains(density) ? density : "comfortable");
        current.setSidebarCollapsed(req.isSidebarCollapsed());
        if (req.getDefaultLandingPage() != null) current.setDefaultLandingPage(req.getDefaultLandingPage());
        if (req.getChartStyle() != null) current.setChartStyle(req.getChartStyle());
        if (req.getTableDensity() != null) current.setTableDensity(req.getTableDensity());
        current.setReducedMotion(req.isReducedMotion());
        current.setHighContrast(req.isHighContrast());
        current.setUpdatedAt(LocalDateTime.now());
        return userRepo.save(current);
    }

    @Transactional
    public UserPreference resetUserPreferences() {
        UserPreference fresh = new UserPreference();
        fresh.setId(DEFAULT_ID);
        fresh.setUpdatedAt(LocalDateTime.now());
        return userRepo.save(fresh);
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

    @Transactional(readOnly = true)
    public List<NotificationPreference> listNotifications() {
        return notifRepo.findAllByOrderByCategoryAscAlertKeyAsc();
    }

    @Transactional
    public NotificationPreference updateNotification(String alertKey, UpdateNotificationRequest req) {
        NotificationPreference n = notifRepo.findByAlertKey(alertKey)
                .orElseThrow(() -> new ResourceNotFoundException("Notification rule not found: " + alertKey));
        if (req.enabled() != null) n.setEnabled(req.enabled());
        if (req.thresholdValue() != null) {
            if (req.thresholdValue().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Threshold cannot be negative.");
            }
            n.setThresholdValue(req.thresholdValue());
        }
        if (req.frequency() != null && !req.frequency().isBlank()) {
            n.setFrequency(req.frequency().trim().toUpperCase(Locale.ROOT));
        }
        if (req.inAppEnabled() != null) n.setInAppEnabled(req.inAppEnabled());
        if (req.emailEnabled() != null) n.setEmailEnabled(req.emailEnabled());
        n.setQuietHoursStart(req.quietHoursStart());
        n.setQuietHoursEnd(req.quietHoursEnd());
        n.setUpdatedAt(LocalDateTime.now());
        return notifRepo.save(n);
    }
}
