# 06. Settings & Configuration Center — Final Engineering Sign-Off

Generated: 2026-12-13T12:56:00+05:30

## Final Verdict: APPROVED FOR PRODUCTION USE (Docker Stack Deployed & Healthy)

The Finance Tracker AI Settings page has been evolved from a 3-card utility page into a comprehensive 15-view searchable Configuration Center under `/settings`, backed by persistent Flyway `V20` SQLite tables, strict bean/domain validation, non-destructive household & rule quality auditing, server-side secret isolation, and live runtime wiring into ingestion, categorization, net worth, budgets, RAG indexing, and React UI appearance/formatting.

## Key Delivered Components

1. **Database & Domain (`V20__settings_configuration_center.sql`)**:
   - `user_preferences`, `household_preferences`, seeded `notification_preferences` (`NP01`–`NP18`), `merchant_rule_history`, and non-destructive schema extensions on `persons`, `accounts`, `credit_cards`, and `merchant_rules`.
2. **Backend REST & Services (`/api/v1/settings-center/*`)**:
   - Controllers: `SettingsCenterController`, `SettingsDataController`.
   - Services: `SettingsOverviewService`, `SettingsPreferencesService`, `HouseholdMemberSettingsService`, `MerchantRuleEngineService`, `MerchantRuleMatcher`, `BackupAndDiagnosticsService`.
   - Runtime consumers wired cleanly: `AutoReferenceService`, `TransactionIngestionWriter`, `StatementImportService`, `NetWorthService`, `BudgetService`, `DocumentIndexingService`, `HybridDocumentRetriever`.
3. **React Frontend (`/settings`)**:
   - Responsive desktop sidebar + mobile horizontal nav + live top search + Overview status badges.
   - Modular section components under `frontend/src/features/settings/sections/` + live global `UserPreferencesContext` controlling `[data-theme]`, `[data-density]`, `[data-motion]`, `[data-contrast]`, currency/grouping (`formatINR`), and dates (`formatUserDate`).

## Known Non-Blocking Item (Observed on Live Environment)

- `pdfVaultKeyConfigured` shows `false` on the live container because `APP_DOCUMENT_PASSWORD_KEY` is currently unset in `.env` (bank PDF vault rule creation throws `500`/validation block until configured, while `APP_TOKEN_ENCRYPTION_KEY` for Gmail OAuth is `true` / configured).
- Headless Playwright interactive browser test was not run (`Vitest` JSDOM + live Nginx `:3000` `curl` proxy checks passed).
