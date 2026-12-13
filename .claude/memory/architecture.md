# System Architecture (Verified)

> Verified directly against `src/main/java/`, `src/main/resources/`, `frontend/src/`, `docker-compose.yml`, and `frontend/nginx.conf` on 2026-12-11.

## 1. High-Level Topology

Finance Tracker AI is a single-deployable Java/Spring Boot backend paired with a React SPA served by Nginx (in Docker) or Vite dev proxy (locally), backed by a local SQLite file database.

```
[React SPA :3000 (Nginx) / :5173 (Vite)] ──(/api/*, /assistant/*)──▶ [Spring Boot :8080]
[Thymeleaf SSR :8080] ─────────────────────────────────────────────▶ [Spring Boot :8080]
[Android SMS Sync / Python Scripts] ──────(/api/v1/import/*)───────▶ [Spring Boot :8080]
                                                                             │
                         ┌───────────────────────────────────────────────────┼──────────────────┐
                         ▼                                                   ▼                  ▼
               [SQLite + Flyway V1–V15 + FTS5]                      [OpenRouter / OpenCode]   [Google OAuth / Gmail]
```

## 2. Backend Package Structure (`com.financetracker.ai`)

| Package | Responsibility | Key Classes |
|---|---|---|
| `controller/` | Thymeleaf SSR & non-v1 endpoints | `HomeController`, `DashboardController`, `ActionController`, `AppPageController`, `AssistantController` (`POST /assistant/ask`), `FloatingChatController` (`/api/v1/chat/widget`), `OAuthCallbackController` (`/callback`, `/api/v1/mailbox/callback`) |
| `controller/api/` | Primary JSON REST API (`/api/v1`) | `ApiController`, `LedgerApiController` (overview, safe-to-spend, accounts, bills, splits, tags, duplicates, insights, budget copy), `CreditCardController` (DTOs), `MailboxController` (DTOs) |
| `service/` | `@Service` / `@Transactional` business logic | `AccountService`, `BillService`, `SafeToSpendCalculator`, `InsightsService`, `DuplicateResolutionService`, `TransactionIngestionWriter`, `RawMessageProcessor`, `TransactionDetailHelper`, `TransactionService`, `DashboardService`, `ImportService`, `GoalService`, `InvestmentService`, `ReferenceService`, `AutoReferenceService`, `ExportService`, `BudgetService`, `CreditCardService`, `MailboxService`, `GoogleOAuthClient`, `GmailSyncService`, `SubscriptionService` |
| `ingestion/` | Statement & email parsers | `CsvStatementParser` (`commons-csv`), `PdfStatementParser` (`pdfbox`), `EmailAlertAndBillParser`, `ParsedTransactionCandidate` |
| `service/assistant/` | Grounded AI assistant orchestration | `FinancialAssistantService`, `AssistantPrompts` |
| `domain/engine/` | Deterministic `BigDecimal` math (`HALF_UP`) | `FinanceEngine` (transfer/investment exclusion, split-aware breakdown, refund netting), `PeriodRange` (DAY/WEEK/MONTH/QUARTER/Indian FY Apr-Mar/CUSTOM) |
| `domain/entity/` | JPA entities (`ddl-auto=validate`) | `BaseEntity` (`Person`, `Account`, `Transaction`), standalone entities (`Bill`, `Budget`, `Category`, `ChatConversation`, `ChatMessage`, `CreditCard`, `DocumentChunk`, `DuplicateCandidate`, `FinancialSourceDocument`, `Goal`, `ImportBatch`, `IngestionCursor`, `Investment`, `MailboxConnection`, `MerchantRule`, `RawMessage`, `Tag`, `TransactionSplit`, `TransactionTag`) |
| `dto/` | Record DTOs + Jakarta Validation + mapping | `DtoMapper`, `Create*Request`, `*Response`, `Views` |
| `repository/jpa/` | Typed Spring Data JPA interfaces | `AccountRepository`, `BudgetRepository`, `CategoryRepository`, `CreditCardRepository`, `FinancialSourceDocumentRepository`, `GoalRepository`, `ImportBatchRepository`, `InvestmentRepository`, `JpaTransactionRepository`, `MailboxConnectionRepository`, `MerchantRuleRepository`, `PersonRepository`, `RawMessageRepository` |
| `repository/` | Legacy `JdbcTemplate` repositories | `TransactionRepository`, `ReferenceRepository`, `ChatConversationRepository`, `ChatMessageRepository` |
| `rules/` | Rule-first SMS parsing | `RuleEngine`, `SmsPatterns`, `ParsedDraft` |
| `ai/` | Hybrid RAG, LLM abstraction & security | `QueryIntentRouter` (Type A/B/C), `DatePeriodParser`, `ConversationFilterState`, `RagQueryHandlers`, `RagComparisonHelper`, `HybridDocumentRetriever` (FTS5 BM25 + LIKE + metadata rerank), `DocumentIndexingService` (HTML/entity sanitizer + FTS5 sync), `NumericGroundingVerifier`, `AssistantLlm`, `OpenRouterApiClient`/`OpenRouterAssistantLlm`, `OpenCodeApiClient`/`OpenCodeAssistantLlm`, `AiClassifier`, `AssistantService`, `ConversationService` |
| `config/` & `exception/` | Security, crypto, web & error handling | `ApiTokenAuthFilter`, `TokenCryptoService` (AES-256-GCM), `EncryptedTokenConverter`, `CorsConfig`, `SecurityHeadersFilter`, `GlobalExceptionHandler`, `PdfPasswordException` |

> **JPA Bootstrap Note:** `FinanceTrackerApplication` uses `@SpringBootApplication(exclude = JdbcRepositoriesAutoConfiguration.class)` so Spring Data *JDBC* does not conflict with SQLite, while Spring Data *JPA* remains active.

## 3. Frontend Structure (`frontend/src/`)

- **Router (`app/router.tsx`):** Nested under `<AppShell />` with 13 routes: `/` (`HomePage`), `/dashboard`, `/transactions`, `/mailbox`, `/credit-cards`, `/subscriptions`, `/import`, `/review`, `/investments`, `/goals`, `/assistant`, `/settings`, `/budget`.
- **HTTP Layer (`services/http/client.ts`):** Uses `credentials: 'same-origin'` and `VITE_API_BASE_URL || ''`. Exposes `getJson`, `postJson`, `postNoBodyJson`, `postVoid`, `deleteVoid`, `postForm` throwing typed `ApiError`.
- **API Modules (`services/api/`):** `budgets.ts`, `chat.ts`, `creditCards.ts`, `dashboard.ts`, `goals.ts`, `imports.ts`, `investments.ts`, `mailbox.ts`, `review.ts`, `settings.ts`, `subscriptions.ts`, `transactions.ts`.
- **Mobile / Native Bridge (`plugins/sms-import.ts`):** Integrates Capacitor (`@capacitor/core`, `@capacitor/ios`) alongside `ImportPage.tsx` for iOS document import and Android SMS sync (`android-sms-sync/`).

## 4. AI & Ingestion Data Flow

1. **SMS / File / Gmail Ingestion:**
   - SMS blocks / `.txt` / `.csv` / Android payloads → `ImportService` computes SHA-256 hashes (`raw_messages`), filters OTP/noise (`RuleEngine`), extracts drafts via rules or `AiClassifier` fallback, detects duplicate fingerprints, and writes `CONFIRMED` or `NEEDS_REVIEW` transactions.
   - Mailbox sync → `MailboxService` + `GmailSyncService` store `MailboxConnection` tokens and track ingested `FinancialSourceDocument` rows.
2. **AI Assistant (`AssistantService` / `FinancialAssistantService`):**
   - `AssistantService.ask()` routes summary/category/transaction intents deterministically through `FinanceEngine` and `TransactionService` before falling back to `AssistantLlm`.
   - `AssistantLlm` is wired via `app.ai.provider` (`openrouter` default, `opencode`, or `none`). `OpenCodeApiClient` forces `tools-enabled: false`. Neither LLM can execute SQL or mutate balances.

## 5. Deployment & Networking

- **Docker Compose (`docker-compose.yml`):** Two services (`backend` on `:8080`, `frontend` on `:3000`→`80`), persistent volume `finance_data:/app/data`, `extra_hosts: host.docker.internal:host-gateway` for host `opencode serve`.
- **Nginx (`frontend/nginx.conf`):** Serves SPA with `try_files $uri $uri/ /index.html` and proxies `/api/` and `/assistant/` to `http://backend:8080`.
- **CORS & Security Headers:** `CorsConfig` defaults to loopback origins (`localhost`/`127.0.0.1` `:3000/:5173`, configurable via `APP_CORS_ALLOWED_ORIGINS`) with `allowCredentials(false)`. `SecurityHeadersFilter` + `frontend/nginx.conf` apply security headers and `Cache-Control: no-store` on API routes. Opt-in `APP_AUTH_MODE=token` gates all non-static/non-callback endpoints.
