# Application Inventory (Source-Verified)

> **Verified:** 2026-12-11 directly against source code, build configs, migrations, and container manifests.

## 1. System Surfaces
1. **React 19 SPA (`frontend/`):** TypeScript 5.9.3 + Vite 8.3.2 + TanStack Query 5.102.8 + React Router 7.18.4 + React Hook Form + Zod; served on `:3000` via Nginx in Docker (`frontend/Dockerfile`) or `:5173` locally (`npm run dev`). Capacitor 8.5.3 iOS native wrapper in `frontend/ios/`.
2. **Spring Boot 3.4.4 Monolith (`src/main/java/com/financetracker/ai/`):** Java 17 backend serving JSON REST (`/api/v1/*`, `/assistant/ask`) and legacy Thymeleaf SSR views (`/`..`/settings`) on `:8080`.
3. **SQLite + Flyway Database:** `jdbc:sqlite:finance-tracker-ai.db` locally / `/app/data/finance-tracker-ai.db` in Docker; Flyway `V1`–`V15` + SQLite FTS5 virtual table `document_chunks_fts`.
4. **Companion Modules:** `android-sms-sync/` (Android SMS sync app), `scripts/` (`extract_sms.py`, `android_sms_sync.py`).

## 2. Frontend Routes (`frontend/src/app/router.tsx`)
All 13 routes render inside `<AppShell />` (top `Navigation` bar + `<main>` + persistent `FloatingChat` widget):
- `/` — `HomePage`
- `/dashboard` — `DashboardPage`
- `/budget` — `BudgetPage`
- `/transactions` — `TransactionsPage`
- `/credit-cards` — `CreditCardsPage`
- `/investments` — `InvestmentsPage`
- `/goals` — `GoalsPage`
- `/subscriptions` — `SubscriptionsPage` (Bills & Recurring Obligations)
- `/mailbox` — `MailboxPage` (Gmail OAuth & source documents)
- `/import` — `ImportPage` (CSV/PDF/TXT upload, SMS paste, resync)
- `/review` — `ReviewPage` (NEEDS_REVIEW queue + duplicate resolution)
- `/assistant` — `AssistantPage` (Dedicated Hybrid RAG assistant)
- `/settings` — `SettingsPage` (Household persons, accounts, rules, backup export/import)
- `*` — `NotFound` redirecting to `/`

## 3. Backend Packages & Key Components
- **Controllers:** `ApiController`, `LedgerApiController`, `CreditCardController`, `MailboxController`, `FloatingChatController`, `AssistantController`, `OAuthCallbackController`, `HomeController`, `DashboardController`, `AppPageController`, `ActionController`.
- **Core Financial Engine:** `FinanceEngine` (BigDecimal `HALF_UP`, transfer/investment exclusion, split-aware expenses, same-period refund netting), `PeriodRange` (`DAY`, `WEEK`, `MONTH`, `QUARTER`, Indian `FY` Apr–Mar, `CUSTOM`), `SafeToSpendCalculator`.
- **Services:** `AccountService`, `AutoReferenceService`, `BillService`, `BudgetService`, `CreditCardService`, `DashboardService`, `DuplicateResolutionService`, `ExportService`, `GmailSyncService`, `GoalService`, `GoogleOAuthClient`, `ImportService`, `InsightsService`, `InvestmentService`, `MailboxService`, `RawMessageProcessor`, `ReferenceService`, `SubscriptionService`, `TransactionDetailHelper`, `TransactionIngestionWriter`, `TransactionService`.
- **Ingestion & Rules:** `CsvStatementParser` (`commons-csv:1.12.0`), `PdfStatementParser` (`pdfbox:3.0.3`), `EmailAlertAndBillParser`, `RuleEngine`, `SmsPatterns`.
- **AI & Hybrid RAG:** `QueryIntentRouter`, `DatePeriodParser`, `RagQueryHandlers`, `RagComparisonHelper`, `HybridDocumentRetriever`, `DocumentIndexingService`, `NumericGroundingVerifier`, `FinancialAssistantService`, `ConversationService`, `AssistantLlm` (`openrouter` / `opencode` / `none`), `AiClassifier`.
- **Security & Infra Config:** `ApiTokenAuthFilter` (`app.auth.mode=none|token`), `TokenCryptoService` & `EncryptedTokenConverter` (AES-256-GCM), `CorsConfig`, `SecurityHeadersFilter`, `GlobalExceptionHandler`.
- **Database Tables (V1–V15):** `persons`, `accounts`, `categories`, `merchant_rules`, `transactions`, `raw_messages`, `import_batches`, `investments`, `goals`, `chat_conversations`, `chat_messages`, `budgets`, `mailbox_connections`, `financial_source_documents`, `credit_cards`, `bills`, `transaction_splits`, `tags`, `transaction_tags`, `duplicate_candidates`, `ingestion_cursors`, `document_chunks`, `document_chunks_fts` (FTS5 virtual table + shadow tables).
