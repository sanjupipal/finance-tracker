# Finance Tracker AI API / Route Inventory

Derived strictly from the supplied Thymeleaf templates and Spring configuration archive.

## Page routes

- `GET /`
- `GET /dashboard`
- `GET /transactions`
- `GET /import`
- `GET /review`
- `GET /investments`
- `GET /goals`
- `GET /assistant`
- `GET /settings`

## POST actions

### Transactions
- `POST /transactions/create`
- `POST /transactions/{id}/delete`

### Import
- `POST /import/paste` — form field `messages`
- `POST /import/upload` — multipart field `file`

### Review
- `POST /review/{id}/approve`
- `POST /review/{id}/reject`
- `POST /review/{id}/recategorize` — form field `categoryId`

### Investments
- `POST /investments/create`

### Goals
- `POST /goals/create`
- `POST /goals/{id}/contribute` — form field `amount`

### Assistant / Chat
- `POST /assistant/ask` — JSON `{ question }`
- `POST /api/v1/chat/widget` — JSON `{ message, conversationId }`

### Settings
- `POST /settings/person` — `name`, `monthlyIncome`
- `POST /settings/account` — `name`, `institution`, `accountType`
- `POST /settings/rule` — `pattern`, `merchantName`, `categoryId`
- `POST /settings/export`
- `POST /settings/import` — multipart `file`

## Backend config observed

- Spring Boot server port: `8080`
- Context path: `/`
- SQLite datasource: `jdbc:sqlite:finance-tracker-ai.db`
- Thymeleaf is enabled with template prefix `classpath:templates/`
- Multipart max file size: `5MB`
- Multipart max request size: `10MB`
- Ollama base URL: `http://localhost:11434`

No Java controller/service/DTO/security source was included in the supplied archive, so undocumented JSON REST endpoints were intentionally not invented.
