# 04. Settings Gap Analysis & Priority Matrix

**Date:** 2026-12-13

---

| Requirement Domain | Current State | Target State (`V20`) | Real Backend/Frontend Wiring |
|---|---|---|---|
| **Overview & Search** | Flat 4-card page | Searchable 14-section Settings Center with live status & unsaved warning | React router + `/api/v1/settings/overview` status summary |
| **Profile & Regional Prefs** | Hardcoded `₹`, `en-IN` | Persisted `user_preferences` (`dateFormat`, `currency`, `decimalPrecision`, `indianNumberGrouping`, `financialYearStartMonth`) | Applied dynamically via central `SettingsContext` + `formatMoney`/`formatDate` utilities |
| **Household Integrity** | Basic name/income | `relationship`, `incomeType`, `incomeFrequency`, annual-to-monthly calc, archive/restore, dependency check, suspicious income warning (`< ₹100/mo` flagged!) | Real dashboard warning + non-destructive archiving |
| **Accounts & Card Prefs** | Managed only in Wealth | Settings view linked cleanly to Wealth managing `includeInNetWorth`, `includeInCashFlow`, `defaultCategoryId`, card thresholds & reminders | Live effect in `NetWorthService` / `SafeToSpendCalculator` |
| **Merchant Rules Engine** | `CONTAINS` only, no priority/audit/test | Exact/Contains/Starts/Ends/Regex (bounded timeout!), priority ordering, dry-run tester against history, quality audit flagging noisy email fragments, version history & rollback, historical reapply w/ preview | `AutoReferenceService` + new `MerchantRuleEngineService` |
| **Automation & Statement Prefs** | Hardcoded thresholds & flags | `household_preferences` persisted controls governing OCR fallback, AI assist, duplicate detection, transfer recognition, auto-confirm threshold | Consumed directly by `RawMessageProcessor`, `StatementImportService`, `TransactionIngestionWriter` |
| **Budget & Notification Rules** | Fixed categories only | 50/75/90/100% warnings, Needs/Wants/Investments split, rollover, quiet hours & alert evaluation | `BudgetService` + `NotificationSettingsService` generating live triggered alerts |
| **AI & RAG Controls** | Env-only flags | Indexed chunk count, manual reindex trigger, clear RAG index, local-only privacy mode, result limit & citation toggles | `DocumentIndexingService` + `HybridDocumentRetriever` + `FinancialAssistantService` |
| **Security & Backup** | Raw JSON dump/import | Manifest (ID, schema version, checksum, module counts), selective export, dry-run restore preview, atomic rollback, storage inspection, sanitized diagnostics download | `BackupManifestService` + `SettingsDiagnosticsService` |
| **Appearance** | Unused dark CSS vars | Light / Dark / System theme, Comfortable / Compact layout, reduced motion, high contrast persisted & applied immediately to `document.documentElement` | `SettingsContext` + `tokens.css` + `base.css` |
