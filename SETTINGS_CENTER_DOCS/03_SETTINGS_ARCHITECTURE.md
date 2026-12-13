# 03. Settings Architecture Design (`V20`)

**Date:** 2026-12-13

---

## 1. Separation of Concerns

Settings are strictly partitioned into 6 explicit storage tiers (never dumping everything into one unvalidated JSON blob):

1. **Typed Domain Tables (SQLite + Flyway `V20`)**:
   - `user_preferences`: Profile (displayName, email, avatarUrl, language, country, state, timezone, dateFormat, timeFormat, firstDayOfWeek), Regional Finance (currency, currencyDisplayStyle, decimalPrecision, indianNumberGrouping, financialYearStartMonth, monthlyReportingStartDay, defaultTxDateRange, defaultDashboardPeriod), Appearance (theme, layoutDensity, sidebarCollapsed, defaultLandingPage, chartStyle, tableDensity, reducedMotion, highContrast).
   - `household_preferences` (singleton household/global behavior rows, strongly typed columns):
     - **Transaction Automation**: `enableMerchantRules`, `enableLocalAiSuggestions`, `defaultUnmatchedCategoryId`, `reviewLowConfidenceThreshold`, `autoApproveThreshold`, `exactDedupEnabled`, `referenceDedupEnabled`, `probableDedupEnabled`, `recognizeOwnAccountTransfers`, `linkCardSettlements`, `excludeTransfersFromExpense`, `defaultTransferCategoryId`, `autoImportTrusted`, `requirePreviewBeforeImport`, `excludeFailedTransactions`, `keepSourceEvidence`, `preserveOriginalDescription`.
     - **Budget Preferences**: `defaultHouseholdMonthlyBudget`, `budgetPeriod`, `needsPct`, `wantsPct`, `investmentsPct`, `rolloverUnusedBudgets`, `budgetResetDay`, `warnAt50`, `warnAt75`, `warnAt90`, `warnAt100`.
     - **Statement Import Preferences**: `stmtAutoDetectBank`, `stmtAutoDetectKind`, `stmtOcrFallbackEnabled`, `stmtAiAssistEnabled`, `stmtMaxUploadMb`, `stmtRequireReconciliation`, `stmtDuplicatePolicy`, `stmtExcludeFailedRows`, `stmtAutoCommitThreshold`, `stmtTempCleanupEnabled`.
     - **Integration & Retention Preferences**: `gmailSyncFrequencyMinutes`, `gmailFinancialFilterEnabled`, `gmailAttachmentsEnabled`, `gmailSyncPausedByDefault`, `emailRetentionDays`, `attachmentRetentionDays`, `aiHistoryRetentionDays`.
     - **AI & RAG Preferences**: `aiLocalOnlyMode`, `externalLlmConsent`, `aiMaskSensitiveFields`, `ragDocIndexingEnabled`, `ragTxRetrievalEnabled`, `ragSemanticSearchEnabled`, `ragHybridRetrievalEnabled`, `ragResultLimit`, `ragMinSimilarity`, `ragCitationsEnabled`, `aiTimeoutSeconds`, `aiMaxResponseTokens`.
     - **Security & Session Preferences**: `sessionTimeoutMinutes`, `requireConfirmDestructive`, `lastBackupAt`, `lastBackupChecksum`.
   - `notification_preferences`: Per-alert-type typed toggles, thresholds, frequency (`IMMEDIATE` | `DAILY_DIGEST` | `WEEKLY`), `inAppEnabled`, `emailEnabled`, `quietHoursStart`, `quietHoursEnd`.
   - Enhanced `persons`: Adds `relationship`, `income_type`, `income_frequency`, `household_contribution_pct`, `employment_status`, `is_primary`, `notes`, `archived_at`.
   - Enhanced `accounts` & `credit_cards`: Adds `display_name`, `account_group`, `include_in_net_worth`, `include_in_cash_flow`, `default_category_id`, `sync_preference`, `low_balance_threshold`; card `warning_threshold_pct`, `default_payment_account_id`, `reminder_enabled`.
   - Enhanced `merchant_rules` + `merchant_rule_history`: Adds `rule_name`, `direction`, `economic_class`, `account_id`, `card_id`, `source_scope`, `priority`, `active`, `confidence`, `match_count`, `last_matched_at`, `created_at`, `updated_at`, plus `merchant_rule_history` for audit & 1-click rollback.
   - `connectors`: Connector registry cleanly listing Gmail (`CONNECTED` / `NEEDS_REAUTH` / `DISCONNECTED`) vs upcoming connectors (`NOT_CONFIGURED` / never faking connected state!).
2. **Server Environment Secrets**: `APP_TOKEN_ENCRYPTION_KEY`, `APP_DOCUMENT_PASSWORD_KEY`, `APP_API_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OPENROUTER_API_KEY` — NEVER stored in SQLite settings tables or returned to frontend!

---

## 2. Settings Navigation IA (13 Sections + Overview)

Desktop: Sticky left category sidebar + live **Settings Search** input jumping straight to matching sections/controls. Mobile: Responsive category picker + clean stacked sections.

1. Overview (`overview`) — status cards + quick links + data-quality alerts
2. Profile & Preferences (`profile`)
3. Household & Members (`household`)
4. Accounts & Cards (`accounts`)
5. Transactions & Categorization (`rules` + **Rule Tester**, **Rule Quality Audit**, **History & Backfill Preview**)
6. Transaction Automation (`automation`)
7. Budget & Financial Planning (`budgets`)
8. Bank & Email Integrations (`integrations` — Gmail controls + Bank PDF Password Vault + Connectors)
9. Statement Import Preferences (`statement`)
10. Notifications & Alerts (`notifications`)
11. AI & Automation (`ai`)
12. Security & Privacy (`security`)
13. Backup & Data Management (`backup`)
14. Appearance & Accessibility (`appearance`)
15. Advanced & Diagnostics (`diagnostics`)
