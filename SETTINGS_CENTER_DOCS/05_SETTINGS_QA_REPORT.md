# 05. Settings & Configuration Center — QA & Verification Report

Generated: 2026-12-13T12:56:00+05:30

## 1. Automated Verification Results

| Check | Result | Exact Observed Scope & Counts |
|---|---|---|
| Backend Gradle build + JUnit + JaCoCo + Checkstyle | **PASS** | `./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon`: `99 tests, 0 failures, 0 errors, 0 skipped`; 0 Checkstyle violations across main & test sources (`<= 300` lines/file) |
| Settings Backend Suites | **PASS** | `SettingsPreferencesAndSecurityTest` (3 tests), `HouseholdAndMerchantRulesEngineTest` (2 tests), `SettingsRuntimeWiringTest` (1 test) against isolated SQLite + Flyway V1..V20 |
| Frontend Lint (ESLint) | **PASS** | `cd frontend && npm run lint`: 0 errors, 0 warnings |
| Frontend Unit & UI Tests (Vitest) | **PASS** | `cd frontend && npm test`: 5 test files, `20 passed (20)` (includes `tests/settings_center.test.tsx`, `vault_gmail.test.tsx`, `ledger_select_all.test.tsx`, `wizard.e2e.test.tsx`, `api.test.ts`) |
| Frontend Production Build | **PASS** | `cd frontend && npm run build` (`tsc -b && vite build`): compiled cleanly (`dist/assets/index-*.js`, `dist/assets/index-*.css`) |
| Docker Compose Rebuild & Deploy | **PASS** | `docker compose up -d --build`: `finance-tracker-backend` Healthy (`V19 -> v20` applied in `00:00.041s`), `finance-tracker-frontend` Started (`nginx/1.31.11` `:3000`) |

## 2. Live API & Data Integrity Verification (`http://localhost:8080` & `:3000`)

- `GET /api/v1/settings-center/overview` (direct `:8080` & proxied `:3000/api/v1/settings-center/overview`): **PASS** — returned all section statuses (`profile: INR · DD/MM/YYYY`, `household: 3 active · 2 quality warning(s)`).
- `GET /api/v1/settings-center/rules/audit`: **PASS** — identified real boilerplate sentence fragments (`MEMBERS LIKE YOU IN THE LAST M`, `INFORM YOU THAT RS`, `YOUR LIT CREDIT CARD`) non-destructively with recommendations.
- `GET /api/v1/settings-center/diagnostics`: **PASS** — reported `schemaVersion: V20`, `flywayMigrationsApplied: 20`, `databaseHealthy: true`, `ocrBinaryAvailable: true`, `oauthKeyConfigured: true`, `ragChunksIndexed: 1756`; zero keys, tokens, or plaintext passwords exposed.
- `GET /api/v1/settings-center/user-preferences`: **PASS** — returned seeded `DEFAULT` profile/regional/appearance preferences (`INR`, `DD/MM/YYYY`, `Asia/Kolkata`, `indianNumberGrouping: true`, `theme: system`).

## 3. Feature-by-Feature Honest Classification

| Capability | Status | Notes |
|---|---|---|
| Flyway `V20` (`user_preferences`, `household_preferences`, `notification_preferences`, enhanced `persons`/`accounts`/`credit_cards`/`merchant_rules`, `merchant_rule_history`) | **PASS** | Verified in Hibernate `ddl-auto: validate` + SQLite runtime migration |
| Profile, Regional Financial Formatting (`₹`/grouping/precision) & Appearance (`light`/`dark`/`system`, `compact`/`comfortable`, `reducedMotion`, `highContrast`) | **PASS** | Persisted in DB and dynamically wired across `UserPreferencesContext` + `format.ts` |
| Household Members (income frequency normalization, non-destructive `₹12` Sa warning, archive/restore, FK-checked remove) | **PASS** | Tested in `HouseholdAndMerchantRulesEngineTest` + verified on live DB |
| Accounts & Cards Settings (`includeInNetWorth` runtime wiring, card cycle/due/threshold prefs) | **PASS** | Verified via `SettingsRuntimeWiringTest` (`NetWorthService` respects toggle) |
| Merchant Rule Engine (5 match types, safe Regex bound, Rule Tester + Conflict check, Quality Audit, History/Rollback, Reapply) | **PASS** | Verified end-to-end in `HouseholdAndMerchantRulesEngineTest` + `settings_center.test.tsx` |
| Transaction Automation, Budgets 50/30/20 Validation & Statement Preferences (`<= 25MB` server cap, OCR/AI toggles) | **PASS** | Wired into `TransactionIngestionWriter`, `StatementImportService`, `BudgetService`, `AutoReferenceService` |
| Integrations (Gmail sync/pause/retry + AES-256-GCM Bank PDF Vault + honest Connector Registry) | **PASS** | Preserved existing OAuth/Vault flows; server-side keys isolated |
| Manifested SHA-256 Backup Export, Dry-Run Preview, Transactional Restore & Aged Attachment Purge (`>=30d`) | **PASS** | Tested in `SettingsPreferencesAndSecurityTest` (secrets excluded) |
| Live Browser Headless Playwright Click-Through on `:3000` | **NOT TESTED** | Verified via Vitest JSDOM (`settings_center.test.tsx`) + live `curl` HTTP checks through Nginx `:3000`; interactive headless browser E2E not executed |
