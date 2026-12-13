# QA Validation Report — Autonomous Product Redesign

**Date:** 2026-12-12  
**Workspace:** `/home/sanju/Desktop/Fnc-app`  
**Audit Cycle:** Phase 7 Continuous Review + Independent Product & Code Audit + Post-Fix Verification  

---

## 1. Automated Build, Lint, Checkstyle & Test Gates

Every command below ran **after the final code edit** across frontend and backend:

| Gate | Command | Result | Exact Metrics / Output |
| :--- | :--- | :--- | :--- |
| **Backend Unit & Integration Tests** | `./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon` | **PASS** | `suites=18 total=59 failures=0 errors=0 skipped=0` (`BUILD SUCCESSFUL in 50s`, `jacocoTestReport` executed) |
| **Backend Checkstyle (Main & Test)** | `./gradlew checkstyleMain checkstyleTest --offline --no-daemon` | **PASS** | Zero Checkstyle violations; max Java file length `<= 298` lines (`checkstyle.xml` limit `300`), zero unused/star imports |
| **Frontend Lint (ESLint)** | `cd frontend && npm run lint` | **PASS** | `eslint .` exited with code `0` (`0` errors) |
| **Frontend Unit Tests (Vitest)** | `cd frontend && npm test` | **PASS** | `Test Files 1 passed (1)`, `Tests 13 passed (13)` (`tests/api.test.ts`, 1.40s) |
| **Frontend Typecheck & Production Build** | `cd frontend && npm run build` | **PASS** | `tsc -b && vite build` exited with code `0` (`206 modules transformed`, built in `1.03s`) |
| **Docker Compose Schema Validation** | `docker compose config --quiet` | **PASS** | Exited with code `0` (`DOCKER_COMPOSE_CONFIG_OK`) |
| **Live Container Runtime (`docker compose up`)** | — | **NOT TESTED** | Docker daemon socket unavailable in execution environment |
| **Live External OAuth / LLM Inference** | — | **NOT TESTED** | Offline test harness runs `app.ai.provider=none` with in-memory SQLite; live Gmail OAuth & Ollama/OpenCode inference are verified structurally and mock-tested, not hit against live external endpoints |

---

## 2. Independent Product, UX, Security & Integration Audit Disposition

An independent subagent (`Independent Product & Code Auditor`) reviewed the full redesigned platform prior to final QA sign-off and reported: **0 CRITICAL**, **2 HIGH**, **4 MEDIUM**, and **5 LOW** findings.

### Resolved Findings (`HIGH` & `MEDIUM` + Key `LOW` Polish)

| Severity | Finding | Resolution Verified |
| :--- | :--- | :--- |
| **HIGH** | Native `window.prompt()` & missing mobile parity in `AccountsPanel.tsx` | **FIXED** — Replaced native prompt with inline `quickBalId` numeric balance editor + Save/Cancel on both `.desktop-table-view` and `.mobile-card-list`. |
| **HIGH** | Broken Ledger drill-down for `UNCATEGORIZED` and split transactions (`TransactionRepository.search`) | **FIXED** — Updated SQL filter in `TransactionRepository.java` to match unsplit `NULL`/`''`/`UNCATEGORIZED` rows as well as `transaction_splits.category_id` rows identically to `FinanceEngine.categoryBreakdown`. Verified by new assertions in `RedesignIntegrationTest`. |
| **MEDIUM** | `QueryIntentRouter` dropped `FY`/`QUARTER`/`WEEK`/`DAY`/`CUSTOM` `uiContext` when `yearMonth` was null, and `AssistantContext` leaked `resetScope: true` across follow-up turns | **FIXED** — Added `fromDate`/`toDate` on `ChatMessageRequest.UiContext`, applied `uiContext` period resolution whenever `!parsedPeriod.explicitInQuestion() && effectivePrev == null`, and cleared `resetScope: false` inside `consumePendingPrompt()`. Verified `FY` scope assertion in `RedesignIntegrationTest`. |
| **MEDIUM** | `FloatingChat` history fetch race condition could overwrite optimistic prompt/typing messages | **FIXED** — Gated `pendingPrompt` execution on `historyReady`, cancelled stale fetches on unmount/close, and prevented fetched history from clobbering `local-` optimistic bubbles. |
| **MEDIUM** | `"SHARED"` credit-card liability leakage & legacy `holderName` display-name mismatch in `NetWorthService` & `SafeToSpendCalculator` | **FIXED** — Extracted shared `NetWorthService.matchesCardOwner` handling `"SHARED"` (requires `linkedPersonId == null` and empty/`Household`/`SHARED`), `personId`, linked `Account.personId`, and Person display names. Verified `SHARED` `cardLiabilities == 0` while `P01` card balance `8000.00` is counted in `RedesignIntegrationTest`. |
| **MEDIUM** | HTTP `client.ts` masked backend `400`/`422` JSON validation/error messages | **FIXED** — Added `extractServerMessage` in `frontend/src/services/http/client.ts` to surface concise backend JSON `error`/`message`/`errors` fields for `4xx` responses while keeping safe fallbacks. Verified in `frontend/tests/api.test.ts`. |
| **LOW** | Deep-link `?txId=` bounded to top 200 recent transactions (`LedgerPanel.tsx`) | **FIXED** — Added dedicated `deepLinkQuery` (`searchTransactions({ ids: [urlTxId], limit: 1 })`) when `urlTxId` is absent from loaded pages so citation/insight links always open the `DetailDrawer`. |
| **LOW** | Mailbox `Disconnect` lacked confirmation dialog (`SourcesPanel.tsx`) | **FIXED** — Added `ConfirmDialog` confirmation flow before `disconnectMut` executes. |
| **LOW** | Dashboard budget progress link used `d.period` instead of active budget month & Action Needed banner left trailing `·` | **FIXED** — Scoped Overview budget bar drill-down to active month `[budgetFrom..budgetTo]` and joined non-empty action banner segments with `.filter(Boolean).join(' · ')`. |

### Remaining Low-Priority Polish Items (Acknowledged / Non-Blocking)

| Item | Notes |
| :--- | :--- |
| Mobile `BillsPanel` candidate-payment `<Select>` | Desktop table renders the candidate selector; mobile card auto-picks the top candidate payment when clicking `Mark Paid`. |
| RHF + `zodResolver` field-level validation plumbing | Forms currently validate with Zod/controlled state and show toast errors cleanly; inline `zodResolver` binding can be added incrementally without changing APIs. |

---

## 3. Acceptance Criteria Verification Matrix (Phase 8: 1–14)

| # | Criterion | Status | Evidence |
| :-: | :--- | :--- | :--- |
| **1** | All pages have a clear purpose | **PASS** | Consolidated into 6 purposeful pillars + Settings (`INFORMATION_ARCHITECTURE.md`); 9 fragmented pages merged into unified tabbed views with legacy route redirects. |
| **2** | All features belong to a coherent product structure | **PASS** | `/`, `/transactions` (`All`, `Needs Review`, `Import & Sources`), `/planning` (`Budgets`, `Bills & Recurring`, `Savings Goals`), `/insights`, `/wealth` (`Net Worth & Accounts`, `Investments`, `Credit Cards`), `/assistant`, `/settings`. |
| **3** | Navigation is intuitive | **PASS** | Sidebar + mobile bottom navigation bar + More sheet with live Needs Review badge, active-state styling, and route aliases. |
| **4** | Related features are meaningfully connected | **PASS** | Category charts & insights filter `/transactions?ids=...` or `?category=...`; Planning totals pull real confirmed transactions; `NetWorthService` dedupes `credit_cards.account_id`. |
| **5** | Dashboard metrics reflect actual application data | **PASS** | `FinanceEngine`, `DashboardService`, `SafeToSpendCalculator`, and `NetWorthService` compute all totals deterministically via `BigDecimal` + `RoundingMode.HALF_UP`; zero mock values. |
| **6** | Every important action has a complete workflow | **PASS** | Verified end-to-end across Quick Add, Edit/Split, Delete (`EntityCleanupService`), Mailbox Purge/Disconnect, Bills Pay, Goal Contribute/Update/Delete, Investment CRUD, Card Record Payment, and Settings CRUD. |
| **7** | No critical buttons or forms are non-functional | **PASS** | Static audit confirmed every button/chart/action triggers a real mutation, drawer, navigation route, or AI prompt; zero decorative placeholders. |
| **8** | The AI assistant can access relevant financial context | **PASS** | 12+ deterministic RAG intents (`RagQueryHandlers` + `RagExtraHandlers`), hybrid SQL + FTS5 document retrieval, `UiContext` period/person awareness, chronological `ChatMessage` persistence, and `NumericGroundingVerifier`. |
| **9** | Users can navigate from insights to supporting records | **PASS** | `InsightsService` populates `supportingTransactionIds`, `categoryId`, and `actionRoute`; `InsightsPage` & `DashboardPage` deep-link into `/transactions?ids=...` and `?txId=...`. |
| **10** | Mobile and desktop experiences are consistent | **PASS** | Responsive grids, `.desktop-table-view` / `.mobile-card-list` parity (including `AccountsPanel` Quick Balance), mobile bottom navigation safe-area offsets. |
| **11** | No unnecessary duplicate functionality remains | **PASS** | Eliminated duplicate floating AI triggers/views cleanly; removed unstyled Tailwind remnants and redundant `/budget` placeholder. |
| **12** | Existing important data and functionality are preserved | **PASS** | Flyway migrations `V1`–`V15` untouched; additive `V16__ux_redesign_and_chat_metadata.sql` applied; backward-compatible APIs & route aliases preserved. |
| **13** | Backend and frontend integration is verified | **PASS** | Typed service modules in `frontend/src/services/api/` verified against Spring Boot DTOs via TypeScript (`tsc -b`), Vitest (`13/13`), and MockMvc integration tests (`RedesignIntegrationTest` + `FinancePlatformE2eTest`). |
| **14** | Automated regression tests pass | **PASS** | Backend `59/59` tests (`0` failures, `0` errors, `0` skipped) + Checkstyle Main & Test + Frontend `13/13` tests + ESLint + Vite build all passed after the final edit. |

---

## 4. Regression & Security Safeguards Verified

- **SQLite Foreign-Key Safe Deletion:** Verified via `RedesignIntegrationTest` (`EntityCleanupService` clears `transaction_splits`, `transaction_tags`, `duplicate_candidates`, `raw_messages`, `import_items`, `bills` references cleanly under `PRAGMA foreign_keys=ON`).
- **Chronological AI Conversation Persistence:** `V16` `seq_no` + `created_at_ms` + `metadata_json` Verified via multi-turn test in `RedesignIntegrationTest`.
- **Prompt Injection Defense & Numerical Grounding:** Retrieved document text wrapped in escaped `<untrusted_evidence>` fences (`FinancialAssistantService`), FTS5 sanitized (`HybridDocumentRetriever`), and `NumericGroundingVerifier` validates LLM numeric claims without whitelisting raw document numbers.
- **No Sensitive Token Leakage in Backups:** `ExportService` excludes `mailbox_connections` OAuth tokens from exported JSON snapshots.
