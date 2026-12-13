# Codebase Inventory — Phase 1 Audit

**Repository:** `/home/sanju/Desktop/Fnc-app`  
**Audit Date:** 2026-12-12  
**Status:** Complete pre-modification inventory

---

## 1. Summary Counts

| Layer | Count | Notes |
|---|---:|---|
| Java Production Files (`src/main/java`) | 152 | Spring Boot 3.4.4, Java 17, Checkstyle 300-line/file rule |
| Java Test Files (`src/test/java`) | 18 | JUnit 5, `@SpringBootTest` + MockMvc, `@DataJpaTest` |
| Flyway Migrations (`src/main/resources/db/migration`) | 16 | `V1` through `V16` (SQLite + FTS5) |
| Legacy Thymeleaf Templates (`src/main/resources/templates`) | 12 | CDN Tailwind + Alpine.js + Chart.js |
| React SPA Source Files (`frontend/src`) | 49 | React 19, TypeScript, Vite, TanStack Query v5 |
| Frontend Test Files (`frontend/tests`) | 1 | `api.test.ts` (13 Vitest specs) |
| Legacy Static Reference Snapshots (`frontend/reference`) | 15 | Mirror of old Thymeleaf HTML templates & config snapshots |

---

## 2. Backend (`src/main/java/com/financetracker/ai/`)

### Entry & Config / Security (`config/`, `exception/`)
- `FinanceTrackerApplication.java`
- `config/ApiTokenAuthFilter.java` — Optional `X-Api-Key` / `Authorization: Bearer` header filter (`app.auth.mode=none|token`).
- `config/CorsConfig.java` — Global CORS policy (`allowCredentials(false)`).
- `config/SecurityHeadersFilter.java` — `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/`, `/assistant/`, `/settings/`.
- `config/TokenCryptoService.java`, `config/EncryptedTokenConverter.java` — AES-GCM encryption at rest for OAuth tokens (`mailbox_connections`).
- `exception/GlobalExceptionHandler.java`, `exception/PdfPasswordException.java`.

### Controllers (`controller/`, `controller/api/`) — 13 classes, 117 route mappings
- **SSR / Legacy Thymeleaf `@Controller`s (4):** `HomeController` (1), `DashboardController` (1), `AppPageController` (7 HTML + 1 JSON `POST /transactions/{id}/delete`), `ActionController` (14 form/redirect actions + dead `jdbc`/`refs` fields).
- **Hybrid `@Controller`s (2):** `AssistantController` (`POST /assistant/ask` `@ResponseBody`), `OAuthCallbackController` (`GET /callback`, `GET /api/v1/mailbox/callback` -> `302` redirect to React SPA).
- **`@RestController`s (7):** `ApiController` (42), `LedgerApiController` (21), `WealthApiController` (11), `CreditCardController` (7), `MailboxController` (6), `FloatingChatController` (2), `HealthController` (1).

### Domain & Persistence (`domain/`, `repository/`)
- **Entities (22 + `BaseEntity`):** `Account`, `Bill`, `Budget`, `Category`, `ChatConversation`, `ChatMessage`, `CreditCard`, `DocumentChunk`, `DuplicateCandidate`, `FinancialSourceDocument`, `Goal`, `ImportBatch`, `IngestionCursor` *(unused)*, `Investment`, `MailboxConnection`, `MerchantRule`, `Person`, `RawMessage`, `Tag`, `Transaction`, `TransactionSplit`, `TransactionTag`.
- **Enums & Models:** `MessageRole` *(active)*, `MsgStatus`, `TxStatus`, `TxType`, `TransactionRow` *(last 4 unused)*.
- **Domain Engine:** `FinanceEngine` (`JdbcTemplate` aggregation, `BigDecimal` `HALF_UP`), `PeriodRange` (Indian FY & calendar periods).
- **Repositories:**
  - `JdbcTemplate`: `TransactionRepository`, `ReferenceRepository`.
  - `Spring Data JPA`: `ChatConversationRepository`, `ChatMessageRepository`, plus 17 interfaces under `repository/jpa/` (`AccountRepository`, `BillRepository`, `BudgetRepository`, `CategoryRepository`, `CreditCardRepository`, `DocumentChunkRepository`, `DuplicateCandidateRepository`, `FinancialSourceDocumentRepository`, `GoalRepository`, `ImportBatchRepository`, `IngestionCursorRepository`, `InvestmentRepository`, `JpaTransactionRepository`, `MailboxConnectionRepository`, `MerchantRuleRepository`, `PersonRepository`, `RawMessageRepository`, `TagRepository`, `TransactionSplitRepository`, `TransactionTagRepository`).

### Services & Ingestion (`service/`, `ingestion/`, `rules/`)
- **Core Services:** `AccountService`, `AutoReferenceService`, `BillService`, `BudgetService`, `CreditCardService`, `DashboardService`, `DuplicateResolutionService`, `EntityCleanupService`, `ExportService`, `GmailSyncService`, `GoalService`, `GoogleOAuthClient`, `ImportService`, `InsightsService`, `InvestmentService`, `MailboxService`, `NetWorthService`, `RawMessageProcessor`, `ReferenceService`, `SafeToSpendCalculator`, `SubscriptionService` *(shim)*, `TransactionDetailHelper`, `TransactionIngestionWriter`, `TransactionService`.
- **Parsers & Rule Engine:** `CsvStatementParser`, `PdfStatementParser`, `EmailAlertAndBillParser`, `ParsedTransactionCandidate`, `RuleEngine`, `SmsPatterns`, `ParsedDraft`.

### AI / RAG (`ai/`, `service/assistant/`)
- `ai/llm/`: `AssistantLlm`, `openrouter/OpenRouterApiClient`, `openrouter/OpenRouterAssistantLlm`, `opencode/OpenCodeApiClient`, `opencode/OpenCodeAssistantLlm`.
- `ai/classifier/`: `AiClassifier` (`aiParseToJson` dead).
- `ai/prompt/`: `ConversationService`.
- `ai/rag/`: `ConversationFilterState`, `DatePeriodParser`, `DocumentIndexingService`, `HybridDocumentRetriever`, `NumericGroundingVerifier`, `QueryIntentRouter`, `RagComparisonHelper`, `RagExtraHandlers`, `RagModels`, `RagQueryHandlers`.
- `ai/assistant/`: `AssistantService` *(legacy wrapper for `POST /assistant/ask`)*.
- `service/assistant/`: `FinancialAssistantService`, `AssistantPrompts`.
- `ai/tools/`: `AssistantToolConfiguration` *(dead Spring AI config)*, `SQLiteLocalDateTimeConverter` *(unapplied JPA converter)*.

### DTOs (`dto/`)
- 24 classes/records: `AndroidImportRequest`, `AndroidSmsItem`, `BudgetResponse`, `BulkTransactionRequest`, `CategorySpendResponse` *(dead)*, `ChatMessageRequest`, `ChatMessageResponse`, `CreateAccountRequest`, `CreateBudgetRequest`, `CreateGoalRequest`, `CreateInvestmentRequest`, `CreatePersonRequest`, `CreateRuleRequest`, `CreateTransactionRequest`, `CreditCardDto`, `DtoMapper`, `GoalSummary`, `MonthlySummaryResponse` *(dead)*, `ParsedTransaction` *(dead)*, `SplitItemRequest`, `TransactionResponse`, `TransactionSearchRequest`, `UpdateTransactionRequest`, `Views`.

---

## 3. Frontend (`frontend/`)

- **App / Shell / Routing:** `main.tsx`, `app/App.tsx`, `app/router.tsx`, `components/layout/{AppShell,Navigation}.tsx`, `context/AssistantContext.tsx`.
- **Common Components:** `components/common/{ui.tsx,FormInput.tsx,FloatingChat.tsx,QuickAddDrawer.tsx}`, `hooks.ts`, `utils/format.ts`, `plugins/sms-import.ts`.
- **Feature Pillars:**
  - `features/dashboard/DashboardPage.tsx` (`/`, `/dashboard`)
  - `features/transactions/{TransactionsPage,LedgerPanel,ReviewPanel,SourcesPanel}.tsx` (`/transactions`, `/review`, `/import`, `/mailbox`)
  - `features/planning/{PlanningPage,BudgetsPanel,BillsPanel,GoalsPanel}.tsx` (`/planning`, `/budget`, `/subscriptions`, `/goals`)
  - `features/insights/InsightsPage.tsx` (`/insights`)
  - `features/wealth/{WealthPage,AccountsPanel,InvestmentsPanel,CreditCardsPanel}.tsx` (`/wealth`, `/investments`, `/credit-cards`)
  - `features/assistant/AssistantPage.tsx` (`/assistant`)
  - `features/settings/SettingsPage.tsx` (`/settings`)
- **HTTP & API Services:** `services/http/client.ts` + 13 modules (`bills`, `budgets`, `chat`, `creditCards`, `dashboard`, `goals`, `imports`, `investments`, `mailbox`, `review`, `settings`, `subscriptions`, `transactions`), `types/domain.ts`.
- **Styles & Deployment:** `styles/{index,tokens,base,components}.css`, `index.html`, `nginx.conf`, `Dockerfile`.

---

## 4. Resources & Empty/Reference Assets

- **Active Configs:** `src/main/resources/{application.yml,application-docker.yml}`, `Dockerfile`, `docker-compose.yml`, `checkstyle.xml`.
- **Dead / Reference Artifacts:** `src/main/resources/finance/finance-config.json`, `src/main/resources/templates/**` (12 HTML files, `layout.html` unreferenced), `src/main/resources/static/{css,js}` (empty), `frontend/public` (empty), `frontend/reference/**` (15 static snapshots), root `*.html` reports.
