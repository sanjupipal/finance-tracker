# Feature Matrix

| ID | Feature | Route(s) / API(s) | Verification Status (Pre-Live) | Target QA Phase |
|---|---|---|---|---|
| F-01 | Period Overview Dashboard (`DAY`/`WEEK`/`MONTH`/`QUARTER`/`FY`/`CUSTOM`, INR formatting, Safe-to-Spend) | `/dashboard`, `GET /api/v1/dashboard/overview`, `/dashboard/safe-to-spend` | Unit + MockMvc tested | Browser + API live test |
| F-02 | Transaction Ledger (CRUD, Search, Splits, Tags, Bulk actions, Source provenance) | `/transactions`, `/api/v1/transactions*` | Unit + MockMvc tested | Browser + API + DB test |
| F-03 | Automated Ingestion (SMS paste, Android JSON, CSV, PDF + password unlock, Resync) | `/import`, `/api/v1/import/*` | Unit + MockMvc tested | Live upload + DB test |
| F-04 | Confidence Review Queue & Cross-Source Duplicate Resolution | `/review`, `/api/v1/transactions/review`, `/api/v1/duplicates*` | Unit + MockMvc tested | Browser + API + DB test |
| F-05 | Bills & Recurring Obligations (CRUD, Candidate Tx link, Mark Paid, Skip, Recurring Detection) | `/subscriptions`, `/api/v1/bills*`, `/api/v1/subscriptions` | Unit + MockMvc tested | Browser + API + DB test |
| F-06 | Budgets (Monthly envelopes, Zero-base summary, Copy Previous Month, 80%/100% alerts) | `/budget`, `/api/v1/budgets*` | Unit + MockMvc tested | Browser + API + DB test |
| F-07 | Accounts & Balances (Liquid balance update, Credit Card CRUD & recommendations) | `/dashboard`, `/credit-cards`, `/api/v1/accounts*`, `/api/v1/credit-cards*` | Unit + MockMvc tested | Browser + API + DB test |
| F-08 | Gmail OAuth Mailbox Integration (Auth URL, State CSRF, Encrypted Tokens, Sync, Purge) | `/mailbox`, `/api/v1/mailbox/*`, `/api/v1/mailbox/callback` | Service tested (Mock/Demo) | Live Demo + OAuth blocked without external creds |
| F-09 | Hybrid RAG AI Assistant & Floating Chat Widget (Type A/B/C routing, FTS5, Citations, Prompt Injection Defense) | `/assistant`, `FloatingChat`, `POST /assistant/ask`, `/api/v1/chat/widget` | Unit + MockMvc tested | Browser + API + Security test |
| F-10 | Investments, Goals, Insights & Settings (Backup Export/Import, Rules, Persons) | `/investments`, `/goals`, `/settings`, `/api/v1/investments*`, `/goals*`, `/settings*`, `/insights` | Unit tested | Browser + API + DB test |
| F-11 | Opt-in API Token Authentication & Security Headers | `ApiTokenAuthFilter`, `SecurityHeadersFilter`, `nginx.conf` | Unit tested | Live deployed header + auth gate check |
