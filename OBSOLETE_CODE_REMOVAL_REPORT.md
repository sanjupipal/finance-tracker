# Obsolete Code Removal Report

**Date:** 2026-12-12  
**Verification Basis:** Exhaustive `grep` cross-reference audit (`CLEANUP_REPORT/OBSOLETE_CODE_REPORT.md`), Gradle compilation/tests (`59/59`), Checkstyle, ESLint, and Vite production build (`206` modules).

---

## 1. Backend Artifacts Removed

### Legacy SSR Controllers, Templates & Static Directories
- `src/main/java/com/financetracker/ai/controller/HomeController.java` *(replaced by JSON [RootController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/RootController.java))*
- `src/main/java/com/financetracker/ai/controller/DashboardController.java`
- `src/main/java/com/financetracker/ai/controller/AppPageController.java`
- `src/main/java/com/financetracker/ai/controller/ActionController.java`
- `src/main/resources/templates/**` (12 legacy CDN-Tailwind/Alpine HTML templates including unreferenced `fragments/layout.html`)
- `src/main/resources/static/{css,js}` (empty directories)
- `src/main/resources/finance/finance-config.json` (unreferenced config file)

### Dead Java Classes, Enums, DTOs & Shims
- `com.financetracker.ai.ai.tools.AssistantToolConfiguration` (unused leftover Spring AI beans)
- `com.financetracker.ai.ai.tools.SQLiteLocalDateTimeConverter` (unapplied converter replaced by [SQLiteTemporalTypeContributor.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/config/SQLiteTemporalTypeContributor.java))
- `com.financetracker.ai.dto.MonthlySummaryResponse`, `CategorySpendResponse`, `ParsedTransaction`
- `com.financetracker.ai.domain.model.TransactionRow`
- `com.financetracker.ai.domain.enums.MsgStatus`, `TxStatus`, `TxType`
- `com.financetracker.ai.domain.entity.IngestionCursor`, `repository.jpa.IngestionCursorRepository`
- `com.financetracker.ai.service.SubscriptionService` (pure pass-through shim to `BillService.subscriptionsAsMaps()`, wired directly in [ApiController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/ApiController.java))

### Dead Methods & Fields Removed in Active Classes
- [AssistantService.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/ai/assistant/AssistantService.java): unused `QueryIntentRouter router` field and `ask(String)`.
- [AiClassifier.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/ai/classifier/AiClassifier.java): unused `aiParseToJson(String)`.
- [GmailSyncService.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/service/GmailSyncService.java): unused `fetchAttachment(...)`.
- [ExportService.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/service/ExportService.java): unused `neutralizeCsvCell(String)`.
- [TransactionIngestionWriter.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/service/TransactionIngestionWriter.java): unused `normalizeMerchantKey(String)`.
- [TransactionRepository.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/repository/TransactionRepository.java): unused `insert`, `updateStatus`, `updateCategory`, and 3-arg `findFingerprintDuplicates`.
- [ReferenceRepository.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/repository/ReferenceRepository.java): unused `categoryForMerchant`.
- [ChatMessageResponse.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/dto/ChatMessageResponse.java): unused `success(String, String)`.
- Unused derived JPA queries removed from `BillRepository`, `DocumentChunkRepository`, `DuplicateCandidateRepository`, `ImportBatchRepository`, `InvestmentRepository`, `MailboxConnectionRepository`, `RawMessageRepository`, and `TransactionTagRepository`.

---

## 2. Frontend Artifacts, Dead UI & Unused Styles Removed

- `frontend/reference/**` (15 stale HTML/config snapshots) and empty `frontend/public/` directory.
- `frontend/src/plugins/sms-import.ts`: removed unused `parseMessages`, mock `'pending'` return values, unused types, and `@ts-ignore` suppressions.
- [FormInput.tsx](file:///home/sanju/Desktop/Fnc-app/frontend/src/components/common/FormInput.tsx): removed unimported `Textarea` and redundant exported `FieldError`.
- [router.tsx](file:///home/sanju/Desktop/Fnc-app/frontend/src/app/router.tsx): removed dead `<div className="state-panel">` JSX inside `<NotFound />` alongside immediate `<Navigate to="/" replace />`.
- [domain.ts](file:///home/sanju/Desktop/Fnc-app/frontend/src/types/domain.ts): removed unused `SelectOption`.
- [subscriptions.ts](file:///home/sanju/Desktop/Fnc-app/frontend/src/services/api/subscriptions.ts): replaced hardcoded default `'2026-09'` with dynamic `new Date().toISOString().slice(0, 7)`.
- [base.css](file:///home/sanju/Desktop/Fnc-app/frontend/src/styles/base.css) & [components.css](file:///home/sanju/Desktop/Fnc-app/frontend/src/styles/components.css): removed unused `.mono`, `.stats-grid`, `.form-grid.compact`, `.hint`, `.section-title`, `.stat-value.brand`, and `.status-pill.approved` selectors (updating [SettingsPage.tsx](file:///home/sanju/Desktop/Fnc-app/frontend/src/features/settings/SettingsPage.tsx) `.form-grid.compact` -> `.form-grid`).

---

## 3. Intentionally Retained Objects (Verified In-Use or Preserved Compatibility)

- `POST /assistant/ask` ([AssistantController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/AssistantController.java)): documented compatibility endpoint tested in `FinancePlatformE2eTest` and proxied by `frontend/nginx.conf`.
- `GET /callback` & `GET /api/v1/mailbox/callback` ([OAuthCallbackController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/OAuthCallbackController.java)): browser Google OAuth redirect handler to React `/mailbox`.
- React route aliases (`/dashboard`, `/review`, `/import`, `/mailbox`, `/budget`, `/subscriptions`, `/goals`, `/investments`, `/credit-cards`) in [router.tsx](file:///home/sanju/Desktop/Fnc-app/frontend/src/app/router.tsx).
- `GmailSyncService.performSimulationSync`: explicit opt-in demo sync mode (`CONNECTED_DEMO`), never invoked on real OAuth failures.
