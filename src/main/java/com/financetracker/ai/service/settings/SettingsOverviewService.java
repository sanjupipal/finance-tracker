package com.financetracker.ai.service.settings;

import com.financetracker.ai.ai.rag.DocumentIndexingService;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.service.BankPdfPasswordService;
import com.financetracker.ai.service.MailboxService;
import com.financetracker.ai.service.SecurityAuditService;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provides Settings Center overview status badges, search catalog, Account/Card preference
 * configuration, and AI/RAG index management actions.
 */
@Service
public class SettingsOverviewService {

    public record SectionStatusDto(
            String key, String title, String description, String status, String summary) {}

    public record AccountPrefRequest(
            String displayName,
            String accountGroup,
            Boolean includeInNetWorth,
            Boolean includeInCashFlow,
            Boolean includeInReports,
            String defaultCategoryId,
            String syncPreference,
            BigDecimal lowBalanceThreshold,
            Boolean active) {}

    public record CardPrefRequest(
            Integer warningThresholdPct,
            String defaultPaymentAccountId,
            Boolean reminderEnabled,
            Integer billingCycleDay,
            Integer dueDay,
            BigDecimal creditLimit) {}

    private final SettingsPreferencesService prefService;
    private final HouseholdMemberSettingsService memberService;
    private final MerchantRuleEngineService ruleService;
    private final BankPdfPasswordService pdfVaultService;
    private final MailboxService mailboxService;
    private final BackupAndDiagnosticsService backupDiagService;
    private final AccountRepository accountRepo;
    private final CreditCardRepository cardRepo;
    private final FinancialSourceDocumentRepository docRepo;
    private final DocumentIndexingService indexingService;
    private final SecurityAuditService auditService;

    public SettingsOverviewService(
            SettingsPreferencesService prefService,
            HouseholdMemberSettingsService memberService,
            MerchantRuleEngineService ruleService,
            BankPdfPasswordService pdfVaultService,
            MailboxService mailboxService,
            BackupAndDiagnosticsService backupDiagService,
            AccountRepository accountRepo,
            CreditCardRepository cardRepo,
            FinancialSourceDocumentRepository docRepo,
            DocumentIndexingService indexingService,
            SecurityAuditService auditService) {
        this.prefService = prefService;
        this.memberService = memberService;
        this.ruleService = ruleService;
        this.pdfVaultService = pdfVaultService;
        this.mailboxService = mailboxService;
        this.backupDiagService = backupDiagService;
        this.accountRepo = accountRepo;
        this.cardRepo = cardRepo;
        this.docRepo = docRepo;
        this.indexingService = indexingService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<SectionStatusDto> overview() {
        var user = prefService.getUserPreferences();
        var hh = prefService.getHouseholdPreferences();
        var members = memberService.listAll(false);
        long memberWarnings = members.stream().mapToLong(m -> m.qualityWarnings().size()).sum();
        var ruleIssues = ruleService.auditRulesQuality();
        var vault = pdfVaultService.status();
        var mailbox = mailboxService.getStatus("GMAIL");
        var diag = backupDiagService.sanitizedDiagnostics();
        var notifs = prefService.listNotifications();
        long enabledNotifs = notifs.stream().filter(n -> n.isEnabled()).count();

        List<SectionStatusDto> sections = new ArrayList<>();
        sections.add(new SectionStatusDto("profile", "Profile & Preferences",
                "Display name, country, FY calendar, currency & date formatting",
                "CONFIGURED", user.getDefaultCurrency() + " · " + user.getDateFormat()));
        sections.add(new SectionStatusDto("household", "Household & Members",
                "Household members, income structures & ownership",
                memberWarnings > 0 ? "ATTENTION" : "CONFIGURED",
                members.size() + " active · " + memberWarnings + " quality warning(s)"));
        sections.add(new SectionStatusDto("accounts", "Accounts & Cards",
                "Net worth inclusion, card limits & alert thresholds",
                "CONFIGURED", accountRepo.count() + " accounts · " + cardRepo.count() + " cards"));
        sections.add(new SectionStatusDto("rules", "Transactions & Categorization",
                "Priority rules, regex tester, quality audit & history",
                ruleIssues.isEmpty() ? "CONFIGURED" : "ATTENTION",
                ruleService.listRules().size() + " rules · " + ruleIssues.size() + " audit flag(s)"));
        sections.add(new SectionStatusDto("automation", "Transaction Automation",
                "Auto-classification thresholds, duplicate & transfer rules",
                "CONFIGURED", hh.isEnableMerchantRules() ? "Rules ON" : "Rules OFF"));
        sections.add(new SectionStatusDto("budgets", "Budget & Planning",
                "50/30/20 allocation, rollover & threshold alerts",
                "CONFIGURED", hh.getNeedsPct() + "/" + hh.getWantsPct() + "/" + hh.getInvestmentsPct()));
        sections.add(new SectionStatusDto("integrations", "Bank & Email Integrations",
                "Gmail sync schedule, PDF password vault & connectors",
                Boolean.TRUE.equals(mailbox.get("connected")) && vault.configured() ? "CONNECTED" : "ATTENTION",
                "Gmail: " + mailbox.get("status") + " · Vault: " + vault.totalRules() + " rules"));
        sections.add(new SectionStatusDto("statement", "Statement Import Preferences",
                "Auto-detection, OCR fallback & reconciliation enforcement",
                "CONFIGURED", "OCR " + (hh.isStmtOcrFallbackEnabled() ? "ON" : "OFF") + " · Max " + hh.getStmtMaxUploadMb() + " MB"));
        sections.add(new SectionStatusDto("notifications", "Notifications & Alerts",
                "Spending thresholds, card dues, budget & system alerts",
                "CONFIGURED", enabledNotifs + "/" + notifs.size() + " alerts active"));
        sections.add(new SectionStatusDto("ai", "AI & Automation",
                "Provider privacy, local-only mode & RAG document index",
                Boolean.TRUE.equals(diag.get("aiProviderConfigured")) ? "ACTIVE" : "DETERMINISTIC",
                diag.get("ragChunksIndexed") + " indexed RAG chunks"));
        sections.add(new SectionStatusDto("security", "Security & Privacy",
                "Key health, token status, retention policies & audit",
                vault.configured() && Boolean.TRUE.equals(diag.get("oauthKeyConfigured")) ? "HEALTHY" : "ATTENTION",
                "OAuth key " + (Boolean.TRUE.equals(diag.get("oauthKeyConfigured")) ? "SET" : "MISSING")));
        sections.add(new SectionStatusDto("backup", "Backup & Data Management",
                "Manifested JSON export, dry-run restore & storage cleanup",
                "READY", "Last backup: " + diag.get("lastBackupAt")));
        sections.add(new SectionStatusDto("appearance", "Appearance & Accessibility",
                "Dark/Light/System theme, density, motion & contrast",
                "CONFIGURED", "Theme: " + user.getTheme() + " · " + user.getLayoutDensity()));
        sections.add(new SectionStatusDto("diagnostics", "Advanced & Diagnostics",
                "Health, Flyway schema, OCR check & sanitized report",
                Boolean.TRUE.equals(diag.get("databaseHealthy")) ? "HEALTHY" : "ERROR",
                "Schema " + diag.get("schemaVersion") + " · App v" + diag.get("applicationVersion")));
        return sections;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listAccountPrefs() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Account a : accountRepo.findAll()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", a.getId());
            m.put("name", a.getName());
            m.put("displayName", a.getDisplayName() != null ? a.getDisplayName() : a.getName());
            m.put("institution", a.getInstitution());
            m.put("accountType", a.getAccountType());
            m.put("personId", a.getPersonId());
            m.put("accountGroup", a.getAccountGroup());
            m.put("includeInSafeToSpend", a.isIncludeInSafeToSpend());
            m.put("includeInNetWorth", a.isIncludeInNetWorth());
            m.put("includeInCashFlow", a.isIncludeInCashFlow());
            m.put("includeInReports", a.isIncludeInReports());
            m.put("defaultCategoryId", a.getDefaultCategoryId());
            m.put("syncPreference", a.getSyncPreference());
            m.put("lowBalanceThreshold", a.getLowBalanceThreshold());
            m.put("active", a.isActive());
            out.add(m);
        }
        return out;
    }

    @Transactional
    public Account updateAccountPrefs(String id, AccountPrefRequest req) {
        Account a = accountRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Account not found: " + id));
        if (req.displayName() != null) a.setDisplayName(req.displayName().trim());
        if (req.accountGroup() != null) a.setAccountGroup(req.accountGroup());
        if (req.includeInNetWorth() != null) a.setIncludeInNetWorth(req.includeInNetWorth());
        if (req.includeInCashFlow() != null) a.setIncludeInCashFlow(req.includeInCashFlow());
        if (req.includeInReports() != null) a.setIncludeInReports(req.includeInReports());
        if (req.defaultCategoryId() != null) a.setDefaultCategoryId(req.defaultCategoryId().isBlank() ? null : req.defaultCategoryId());
        if (req.syncPreference() != null) a.setSyncPreference(req.syncPreference());
        if (req.lowBalanceThreshold() != null) a.setLowBalanceThreshold(req.lowBalanceThreshold());
        if (req.active() != null) a.setActive(req.active());
        return accountRepo.save(a);
    }

    @Transactional
    public CreditCard updateCardPrefs(String id, CardPrefRequest req) {
        CreditCard c = cardRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Credit card not found: " + id));
        if (req.warningThresholdPct() != null) {
            c.setWarningThresholdPct(Math.max(10, Math.min(100, req.warningThresholdPct())));
        }
        if (req.defaultPaymentAccountId() != null) {
            c.setDefaultPaymentAccountId(req.defaultPaymentAccountId().isBlank() ? null : req.defaultPaymentAccountId());
        }
        if (req.reminderEnabled() != null) c.setReminderEnabled(req.reminderEnabled());
        if (req.billingCycleDay() != null) c.setBillingCycleDay(Math.max(1, Math.min(31, req.billingCycleDay())));
        if (req.dueDay() != null) c.setDueDay(Math.max(1, Math.min(31, req.dueDay())));
        if (req.creditLimit() != null && req.creditLimit().compareTo(BigDecimal.ZERO) >= 0) {
            c.setCreditLimit(req.creditLimit());
        }
        return cardRepo.save(c);
    }

    @Transactional
    public int reindexAllRagDocuments() {
        int chunks = 0;
        for (FinancialSourceDocument doc : docRepo.findAll()) {
            if (doc.getExtractedText() != null && !doc.getExtractedText().isBlank()) {
                chunks += indexingService.indexDocument(
                        doc.getId(), doc.getExtractedText(), doc.getDocDate(), null, doc.getExtractionMetadata());
            }
        }
        auditService.record("RAG_REINDEX", "HOUSEHOLD", "DOCUMENT_CHUNKS", "ALL",
                "SUCCESS", "Reindexed " + chunks + " chunks");
        return chunks;
    }

    @Transactional
    public void clearAllRagChunks() {
        for (FinancialSourceDocument doc : docRepo.findAll()) {
            indexingService.deleteDocumentChunks(doc.getId());
        }
        auditService.record("RAG_INDEX_CLEARED", "HOUSEHOLD", "DOCUMENT_CHUNKS", "ALL",
                "SUCCESS", "Cleared indexed RAG chunks per user privacy request");
    }
}
