# API Inventory

> Source-verified across all controllers in `src/main/java/com/financetracker/ai/controller/`.

## 1. JSON REST API (`/api/v1/*`)
- **Dashboard & Accounts (`ApiController`, `LedgerApiController`):**
  - `GET /api/v1/dashboard/summary`, `/breakdown`, `/goals`, `/recent`, `/runway`, `/forecast`
  - `GET /api/v1/dashboard/overview?periodType=&value=&fromDate=&toDate=&personId=`
  - `GET /api/v1/dashboard/safe-to-spend?windowDays=&yearMonth=&personId=`
  - `GET /api/v1/insights`
  - `GET /api/v1/accounts/overview`, `PATCH /api/v1/accounts/{id}/balance`
- **Transactions, Splits, Tags & Review (`ApiController`, `LedgerApiController`):**
  - `GET /api/v1/transactions`, `POST /api/v1/transactions`, `PATCH /api/v1/transactions/{id}`, `DELETE /api/v1/transactions/{id}`
  - `POST /api/v1/transactions/search`
  - `PUT /api/v1/transactions/{id}/splits`, `PUT /api/v1/transactions/{id}/tags`, `GET /api/v1/transactions/{id}/source`, `POST /api/v1/transactions/bulk`
  - `GET /api/v1/transactions/review`, `POST /api/v1/transactions/{id}/approve`, `POST /api/v1/transactions/{id}/reject`, `POST /api/v1/transactions/{id}/recategorize`
  - `GET /api/v1/tags`
  - `GET /api/v1/duplicates`, `POST /api/v1/duplicates/{id}/resolve`
- **Bills & Subscriptions (`ApiController`, `LedgerApiController`):**
  - `GET /api/v1/bills`, `GET /api/v1/bills/upcoming`, `GET /api/v1/bills/recurring`
  - `POST /api/v1/bills`, `POST /api/v1/bills/{id}/mark-paid`, `POST /api/v1/bills/{id}/skip`, `DELETE /api/v1/bills/{id}`
  - `GET /api/v1/subscriptions`
- **Budgets, Investments & Goals (`ApiController`, `LedgerApiController`):**
  - `GET /api/v1/budgets?yearMonth=`, `GET /api/v1/budgets/zerobase?yearMonth=`, `POST /api/v1/budgets`, `DELETE /api/v1/budgets/{id}`, `POST /api/v1/budgets/copy-previous?yearMonth=`
  - `GET /api/v1/investments`, `GET /api/v1/investments/allocation`, `POST /api/v1/investments`
  - `GET /api/v1/goals`, `POST /api/v1/goals`, `POST /api/v1/goals/{id}/contribute`
- **Credit Cards (`CreditCardController`):**
  - `GET /api/v1/credit-cards`, `GET /api/v1/credit-cards/{id}`, `POST /api/v1/credit-cards`, `PUT /api/v1/credit-cards/{id}`, `DELETE /api/v1/credit-cards/{id}`, `GET /api/v1/credit-cards/recommend`
- **Ingestion & Mailbox (`ApiController`, `MailboxController`, `OAuthCallbackController`):**
  - `GET /api/v1/import/batches`, `GET /api/v1/import/sync-stats`, `POST /api/v1/import/paste`, `POST /api/v1/import/upload`, `POST /api/v1/import/resync`, `POST /api/v1/import/android`, `POST /api/v1/import/file-sync`
  - `GET /api/v1/mailbox/status`, `GET /api/v1/mailbox/auth-url`, `POST /api/v1/mailbox/connect`, `POST /api/v1/mailbox/disconnect`, `POST /api/v1/mailbox/sync`, `GET /api/v1/mailbox/documents`, `GET /api/v1/mailbox/callback` (and `/callback`)
- **Settings & Backup (`ApiController`):**
  - `GET /api/v1/settings/categories`, `GET /api/v1/settings/persons`, `GET /api/v1/settings/accounts`, `GET /api/v1/settings/rules`
  - `POST /api/v1/settings/person`, `POST /api/v1/settings/account`, `POST /api/v1/settings/rule`
  - `GET /api/v1/settings/export`, `POST /api/v1/settings/import`
- **AI Assistant & Floating Chat (`AssistantController`, `FloatingChatController`, `ApiController`):**
  - `POST /assistant/ask` (deliberately outside `/api/v1`), `GET /api/v1/assistant/briefing`
  - `POST /api/v1/chat/widget`, `GET /api/v1/chat/conversations/{id}/messages`

## 2. Legacy Thymeleaf SSR Routes (`HomeController`, `DashboardController`, `AppPageController`, `ActionController`)
- `GET /`, `/dashboard`, `/transactions`, `/import`, `/review`, `/investments`, `/goals`, `/assistant`, `/settings`
- `POST /transactions/create`, `/transactions/{id}/delete`, `/review/{id}/approve|reject|recategorize`, `/import/paste|upload`, `/settings/export|import|person|account|rule`, `/investments/create`, `/goals/create|contribute`
