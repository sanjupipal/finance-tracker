package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "household_preferences")
public class HouseholdPreference {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id = "DEFAULT";

    @Column(name = "enable_merchant_rules", nullable = false)
    private boolean enableMerchantRules = true;

    @Column(name = "enable_local_ai_suggestions", nullable = false)
    private boolean enableLocalAiSuggestions = true;

    @Column(name = "default_unmatched_category_id", length = 50)
    private String defaultUnmatchedCategoryId;

    @Column(name = "review_low_confidence_threshold", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal reviewLowConfidenceThreshold = new BigDecimal("0.8000");

    @Column(name = "auto_approve_threshold", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal autoApproveThreshold = new BigDecimal("0.9000");

    @Column(name = "exact_dedup_enabled", nullable = false)
    private boolean exactDedupEnabled = true;

    @Column(name = "reference_dedup_enabled", nullable = false)
    private boolean referenceDedupEnabled = true;

    @Column(name = "probable_dedup_enabled", nullable = false)
    private boolean probableDedupEnabled = true;

    @Column(name = "recognize_own_account_transfers", nullable = false)
    private boolean recognizeOwnAccountTransfers = true;

    @Column(name = "link_card_settlements", nullable = false)
    private boolean linkCardSettlements = true;

    @Column(name = "exclude_transfers_from_expense", nullable = false)
    private boolean excludeTransfersFromExpense = true;

    @Column(name = "default_transfer_category_id", length = 50)
    private String defaultTransferCategoryId = "TRF01";

    @Column(name = "auto_import_trusted", nullable = false)
    private boolean autoImportTrusted = true;

    @Column(name = "require_preview_before_import", nullable = false)
    private boolean requirePreviewBeforeImport = true;

    @Column(name = "exclude_failed_transactions", nullable = false)
    private boolean excludeFailedTransactions = true;

    @Column(name = "keep_source_evidence", nullable = false)
    private boolean keepSourceEvidence = true;

    @Column(name = "preserve_original_description", nullable = false)
    private boolean preserveOriginalDescription = true;

    @Column(name = "default_household_monthly_budget", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal defaultHouseholdMonthlyBudget = new BigDecimal("100000.00");

    @Column(name = "budget_period", length = 20, nullable = false)
    private String budgetPeriod = "MONTHLY";

    @Column(name = "needs_pct", nullable = false)
    private int needsPct = 50;

    @Column(name = "wants_pct", nullable = false)
    private int wantsPct = 30;

    @Column(name = "investments_pct", nullable = false)
    private int investmentsPct = 20;

    @Column(name = "rollover_unused_budgets", nullable = false)
    private boolean rolloverUnusedBudgets = false;

    @Column(name = "budget_reset_day", nullable = false)
    private int budgetResetDay = 1;

    @Column(name = "warn_at_50", nullable = false)
    private boolean warnAt50 = false;

    @Column(name = "warn_at_75", nullable = false)
    private boolean warnAt75 = true;

    @Column(name = "warn_at_90", nullable = false)
    private boolean warnAt90 = true;

    @Column(name = "warn_at_100", nullable = false)
    private boolean warnAt100 = true;

    @Column(name = "stmt_auto_detect_bank", nullable = false)
    private boolean stmtAutoDetectBank = true;

    @Column(name = "stmt_auto_detect_kind", nullable = false)
    private boolean stmtAutoDetectKind = true;

    @Column(name = "stmt_ocr_fallback_enabled", nullable = false)
    private boolean stmtOcrFallbackEnabled = true;

    @Column(name = "stmt_ai_assist_enabled", nullable = false)
    private boolean stmtAiAssistEnabled = false;

    @Column(name = "stmt_max_upload_mb", nullable = false)
    private int stmtMaxUploadMb = 15;

    @Column(name = "stmt_require_reconciliation", nullable = false)
    private boolean stmtRequireReconciliation = true;

    @Column(name = "stmt_duplicate_policy", length = 30, nullable = false)
    private String stmtDuplicatePolicy = "FLAG_FOR_REVIEW";

    @Column(name = "stmt_exclude_failed_rows", nullable = false)
    private boolean stmtExcludeFailedRows = true;

    @Column(name = "stmt_auto_commit_threshold", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal stmtAutoCommitThreshold = new BigDecimal("0.9000");

    @Column(name = "stmt_temp_cleanup_enabled", nullable = false)
    private boolean stmtTempCleanupEnabled = true;

    @Column(name = "gmail_sync_frequency_minutes", nullable = false)
    private int gmailSyncFrequencyMinutes = 60;

    @Column(name = "gmail_financial_filter_enabled", nullable = false)
    private boolean gmailFinancialFilterEnabled = true;

    @Column(name = "gmail_attachments_enabled", nullable = false)
    private boolean gmailAttachmentsEnabled = true;

    @Column(name = "email_retention_days", nullable = false)
    private int emailRetentionDays = 365;

    @Column(name = "attachment_retention_days", nullable = false)
    private int attachmentRetentionDays = 365;

    @Column(name = "ai_history_retention_days", nullable = false)
    private int aiHistoryRetentionDays = 180;

    @Column(name = "ai_local_only_mode", nullable = false)
    private boolean aiLocalOnlyMode = true;

    @Column(name = "external_llm_consent", nullable = false)
    private boolean externalLlmConsent = false;

    @Column(name = "ai_mask_sensitive_fields", nullable = false)
    private boolean aiMaskSensitiveFields = true;

    @Column(name = "rag_doc_indexing_enabled", nullable = false)
    private boolean ragDocIndexingEnabled = true;

    @Column(name = "rag_tx_retrieval_enabled", nullable = false)
    private boolean ragTxRetrievalEnabled = true;

    @Column(name = "rag_semantic_search_enabled", nullable = false)
    private boolean ragSemanticSearchEnabled = true;

    @Column(name = "rag_hybrid_retrieval_enabled", nullable = false)
    private boolean ragHybridRetrievalEnabled = true;

    @Column(name = "rag_result_limit", nullable = false)
    private int ragResultLimit = 5;

    @Column(name = "rag_min_similarity", columnDefinition = "DECIMAL(4, 2)", nullable = false)
    private BigDecimal ragMinSimilarity = new BigDecimal("0.30");

    @Column(name = "rag_citations_enabled", nullable = false)
    private boolean ragCitationsEnabled = true;

    @Column(name = "ai_timeout_seconds", nullable = false)
    private int aiTimeoutSeconds = 30;

    @Column(name = "ai_max_response_tokens", nullable = false)
    private int aiMaxResponseTokens = 800;

    @Column(name = "session_timeout_minutes", nullable = false)
    private int sessionTimeoutMinutes = 60;

    @Column(name = "require_confirm_destructive", nullable = false)
    private boolean requireConfirmDestructive = true;

    @Column(name = "last_backup_at")
    private LocalDateTime lastBackupAt;

    @Column(name = "last_backup_checksum", length = 128)
    private String lastBackupChecksum;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();
}
