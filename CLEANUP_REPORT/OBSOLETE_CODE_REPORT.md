# Obsolete & Duplicate Code Report — Phase 1

**Scope:** Every backend class/method/field/template/asset and every frontend component/route/service/style verified by cross-reference (`grep`, static call-graph inspection, compilation, and tests).

---

## 1. Verified Dead Backend Classes, Enums, DTOs & Assets (Safe to Remove / Clean)

| Artifact | Location | Evidence of Deadness |
|---|---|---|
| `AssistantToolConfiguration` | `src/main/java/com/financetracker/ai/ai/tools/AssistantToolConfiguration.java` | Spring AI tool beans; Spring AI dependency is not present and zero callers inject them. |
| `MonthlySummaryResponse` | `src/main/java/com/financetracker/ai/dto/MonthlySummaryResponse.java` | Only referenced by `AssistantToolConfiguration`. |
| `CategorySpendResponse` | `src/main/java/com/financetracker/ai/dto/CategorySpendResponse.java` | Only referenced by `AssistantToolConfiguration`. |
| `ParsedTransaction` | `src/main/java/com/financetracker/ai/dto/ParsedTransaction.java` | Replaced by `ParsedTransactionCandidate` / `ParsedDraft`; zero references. |
| `TransactionRow` | `src/main/java/com/financetracker/ai/domain/model/TransactionRow.java` | Unused record; zero references. |
| `MsgStatus`, `TxStatus`, `TxType` | `src/main/java/com/financetracker/ai/domain/enums/` | Zero usages; services use string constants directly (keep `MessageRole` or verify). |
| `SQLiteLocalDateTimeConverter` | `src/main/java/com/financetracker/ai/ai/tools/SQLiteLocalDateTimeConverter.java` | `@Converter` with zero `@Convert` usages; either replace with canonical ISO-text converter fixing SQLite dates or remove. |
| `IngestionCursor` & `IngestionCursorRepository` | `domain/entity/IngestionCursor.java`, `repository/jpa/IngestionCursorRepository.java` | Zero references in `src/main` or `src/test` (table `ingestion_cursors` itself staged/deprecated). |
| `finance-config.json` | `src/main/resources/finance/finance-config.json` | Zero references anywhere in codebase. |
| `templates/fragments/layout.html` | `src/main/resources/templates/fragments/layout.html` | Never included via `th:replace`/`th:insert` by any template. |
| Empty static asset dirs | `src/main/resources/static/{css,js}`, `frontend/public` | Empty directories with zero files. |

---

## 2. Verified Dead Fields & Methods in Active Backend Classes

- `ActionController.java:31,35,44-45`: unused `JdbcTemplate jdbc` and `ReferenceRepository refs` fields (plus entire SSR HTML/form controller is superseded by React SPA + `/api/v1` — evaluate staging SSR removal vs keeping compatibility).
- `AssistantService.java:15,20,23-25`: unused `QueryIntentRouter router` field and unused `ask(String)` overload.
- `AiClassifier.java:74-86`: unused `aiParseToJson(String)`.
- `ExportService.java:57-65`: unused `neutralizeCsvCell(String)`.
- `TransactionIngestionWriter.java:185-187`: unused `normalizeMerchantKey(String)`.
- `GmailSyncService.java:136-151`: unused `fetchAttachment(...)`.
- `TransactionRepository.java:115-138,175-178`: unused `insert(...)`, `updateStatus(...)`, `updateCategory(...)`, and 3-arg `findFingerprintDuplicates(...)`.
- `ReferenceRepository.java:22-30`: unused `categoryForMerchant(String)`.
- Unused JPA repository derived methods: `BillRepository.findByStatusInAndNextDueDateLessThanEqualOrderByNextDueDateAsc`, `DocumentChunkRepository.findByDocumentIdOrderByChunkIndexAsc`, `DuplicateCandidateRepository.findByPrimaryTxIdOrCandidateTxId`, `ImportBatchRepository.findByStatus`, `InvestmentRepository.findByPersonId`, `MailboxConnectionRepository.findByProvider`, `RawMessageRepository.findByProcessingStatus`, `TransactionTagRepository.findByTagId`.
- `ChatMessageRequest.java:11,14,18`: `history` / `HistoryMessage` accepted but ignored by `FloatingChatController`.
- `ChatMessageResponse.java:30-32`: unused `success(String, String)` factory.
- `SubscriptionService.java`: pure pass-through shim to `BillService.subscriptionsAsMaps()`.

---

## 3. Legacy SSR Controllers & Templates (Migration Evaluation)

The React SPA (`:3000` / built bundle) is the primary UI per `AGENTS.md`. However, the backend still retains **12 Thymeleaf templates** and **4 SSR controllers** (`HomeController`, `DashboardController`, `AppPageController`, `ActionController`):
- Note `ActionController` duplicates 14 mutation endpoints (`POST /transactions/create`, `/review/*/approve|reject|recategorize`, `/import/*`, `/settings/*`, `/investments/create`, `/goals/*`), returns HTML directly on `POST /import/paste|upload`, swallows validation errors behind `?error=...` params nothing renders, and mixes `POST /transactions/{id}/delete` returning `204` inside a `<form method="post">`.
- `templates/fragments/floating-chat.html:183` hardcodes a single shared UUID `conversationId` for all SSR users.
- **Cleanup strategy:** Remove obsolete SSR controllers/templates (`HomeController`, `DashboardController`, `AppPageController`, `ActionController`, `templates/**`) ONLY cleanly if no test or active deployment relies on them (note `HomeController` owns `GET /` on `:8080`!), OR audit dependencies/tests and confirm safe deprecation/removal with SPA/JSON fallback on `:8080`! Keep `POST /assistant/ask` (`AssistantController`) because `FinancePlatformE2eTest` & `frontend/nginx.conf` explicitly preserve it.

---

## 4. Duplicate Backend Logic to Consolidate

1. **Person Filter (`ALL` / `SHARED` / `personId`)**: Duplicated across 7+ places (`FinanceEngine`, `TransactionRepository`, `AccountService`, `DashboardService`, `InsightsService`, `RagQueryHandlers`, `NetWorthService`, `SafeToSpendCalculator`). Extract one shared `SqlFilterHelper` / domain helper.
2. **`toBd(Object)` BigDecimal Conversion**: Duplicated in `BudgetService`, `InsightsService`, and `RagComparisonHelper`.
3. **Date Formatting & Parsing**: Duplicated across `CsvStatementParser`, `PdfStatementParser`, `EmailAlertAndBillParser`, `SmsPatterns`.
4. **Category Keyword Inference**: Duplicated between `AutoReferenceService.inferCategoryId` and `QueryIntentRouter.detectCategories`.

---

## 5. Frontend Dead Code, Unused Exports, CSS & Reference Snapshots

- **Dead Component Props/Exports:** `Textarea`, `FieldError` (`components/common/FormInput.tsx:11-17`); `SMSImportPlugin.parseMessages` + `ParseMessagesResult` / `ImportFileResult` (`plugins/sms-import.ts:1-14,40-55`).
- **Unreachable JSX in Route:** `NotFound` (`app/router.tsx:16-23`) renders `<div className="state-panel"><strong>Page not found.</strong>` alongside `<Navigate to="/" replace />`, so the message never displays.
- **Unused Types:** `SelectOption` (`types/domain.ts:1`).
- **Uncalled Frontend API Wrappers:** `upcomingBills` (`bills.ts:8`), `getRunway` / `currentYearMonth` (`dashboard.ts:36,44`), `importFileSync` (`imports.ts:24`), `recategorizeTransaction` (`review.ts:32`), `getSubscriptions` (`subscriptions.ts:27`).
- **Unused / Duplicate CSS Selectors:** `.mono`, `.stats-grid`, `.form-grid.compact`, `.hint` (`styles/base.css` + `components.css` media queries); `.section-title`, `.stat-value.brand`, `.status-pill.approved` (`styles/components.css`).
- **Stale Reference Directory:** `frontend/reference/thymeleaf/**` (12 static copies of Thymeleaf HTML) + stale config snapshots (`frontend/reference/{API-INVENTORY.md,application.yml,finance-config.json}`).
- **Mock / Hardcoded Values:** `gmail` simulation sync (`GmailSyncService.performSimulationSync`, opt-in demo mode), hardcoded `yearMonth = '2026-09'` in `frontend/src/services/api/subscriptions.ts:31`.
