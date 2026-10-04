# Finance Tracker AI — React Frontend

A TypeScript + React migration of the supplied Finance Tracker Thymeleaf UI.

## What was mapped from the supplied source

The provided archive contains the Thymeleaf templates, fragments, database migrations, finance configuration, and Spring configuration. The templates define these page routes and actions:

| Area | Page | Read source | Mutations |
| --- | --- | --- | --- |
| Home | `/` | Static Thymeleaf content | Navigation only |
| Dashboard | `/dashboard` | Server-rendered summary/breakdown/recent rows | None |
| Transactions | `/transactions` | Server-rendered categories/persons/accounts/rows | `POST /transactions/create`, `POST /transactions/{id}/delete` |
| Import | `/import` | Server-rendered result/batches | `POST /import/paste`, `POST /import/upload` |
| Review | `/review` | Server-rendered rows/categories | `POST /review/{id}/approve`, `/reject`, `/recategorize` |
| Investments | `/investments` | Server-rendered rows | `POST /investments/create` |
| Goals | `/goals` | Server-rendered rows | `POST /goals/create`, `POST /goals/{id}/contribute` |
| Assistant | `/assistant` | Static page | `POST /assistant/ask` JSON |
| Settings | `/settings` | Server-rendered persons/accounts/rules/categories | `POST /settings/person`, `/account`, `/rule`, `/export`, `/import` |
| Floating chat | global fragment | None | `POST /api/v1/chat/widget` JSON |

The Spring configuration supplied with the templates uses port `8080`.

## Architecture

- React 19 + TypeScript
- Vite
- React Router DOM
- TanStack Query for server state/cache/invalidation
- React Hook Form + Zod for form handling and validation
- Centralized `fetch` abstraction (no CSRF/auth plumbing)
- Feature-based page organization
- Custom CSS that preserves the supplied yellow/slate visual language instead of introducing a new UI system

## API integration

Every feature page calls the JSON REST API under `/api/v1` through typed
services in `src/services/api/` (`dashboard.ts`, `transactions.ts`,
`imports.ts`, `review.ts`, `investments.ts`, `goals.ts`, `settings.ts`,
`chat.ts`), all routing through the centralized HTTP client
`src/services/http/client.ts` (`getJson`/`postJson`/`postNoBodyJson`/
`postVoid`/`deleteVoid`/`postForm`). There is no HTML scraping — the
transitional `legacy.ts` + `parsers.ts` adapter has been removed. The
assistant page and the floating chat widget call `POST /assistant/ask`
and `POST /api/v1/chat/widget` respectively.

## Run locally

```bash
npm install
npm run dev
```

Frontend: `http://localhost:5173`

Backend: `http://localhost:8080`

The Vite dev server proxies `/api` and `/assistant` to `VITE_BACKEND_ORIGIN` (default `http://localhost:8080`). In local development `.env` sets `VITE_API_BASE_URL=http://localhost:8080`, so the client calls the backend directly (cross-origin; CORS allows `localhost:5173`). Leave `VITE_API_BASE_URL` empty to instead go same-origin through the Vite proxy.

## Quality commands

```bash
npm run lint
npm test
npm run build
```

## Scope note: Budget

No `templates/budget/index.html` or budget backend route was present in the supplied archive. The React route `/budget` is deliberately an explicit unavailable-contract state rather than a fabricated budget workflow.
