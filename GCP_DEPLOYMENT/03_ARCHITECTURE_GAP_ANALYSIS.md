# 03 Architecture Gap Analysis

**Date:** 2026-12-13  
**Purpose:** Map local SQLite + Docker Compose architecture to Cloud Run + Cloud SQL + Firebase

---

## 1. Current Local Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Docker Compose Stack                       │
├─────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  :3000  ┌─────────────────┐                   │
│  │  frontend       │ ◄───────│  nginx.conf     │◄── React SPA      │
│  │  (Node + Nginx) │         │  proxy /api,     │   (index.html)    │
│  │                 │         │  /assistant      │                   │
│  └────────┬────────┘         └────────┬────────┘                   │
│           │                           │                              │
│           │  :8080                    │                              │
│           ▼                           ▼                              │
│  ┌────────────────────────────────────────────────────────┐        │
│  │                 finance-tracker-backend              │        │
│  │  Spring Boot 3.4.4, Java 17, SQLite, Tesseract OCR   │        │
│  │                                                        │        │
│  │  Controllers      Services           Repositories    │        │
│  │  ────────────     ─────────         ──────────────   │        │
│  │  ApiController    TransactionSrv  JPA/JdbcTemplate   │        │
│  │  ...              MailboxService  SQLiteDialect      │        │
│  │                   GmailSyncSvc    Flyway V1-V20      │        │
│  │                   FinanceEngine    FTS5 (vd triggers)│        │
│  └────────────────────────────────────────────────────────┘        │
│           │                                                        │
│           │  SQLite file (finance-tracker-ai.db)                   │
│           ▼                                                        │
│  ┌────────────────────────────────────────────────────────┐        │
│  │               Docker Volume (finance_data)           │        │
│  │                Persistent SQLite database            │        │
│  └────────────────────────────────────────────────────────┘        │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 2. Target GCP Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              GCP Cloud Architecture                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────────┐                                                        │
│  │ Firebase         │  Global CDN                                        │
│  │ Hosting          │  Static files (JS, CSS, index.html)               │
│  │                  │  Rewrites: /api/** → Cloud Run                     │
│  │  ┌─────────────┐ │  Rewrites: /assistant/** → Cloud Run                │
│  │  │  React SPA  │ │                                                        │
│  │  └─────────────┘ │                                                        │
│  └────────┬─────────┘                                                        │
│           │                                                                  │
│           │ HTTPS (managed cert)                                             │
│           ▼                                                                  │
│  ┌────────────────────────────────────────────────────────────────────┐       │
│  │                     Cloud Run - Backend                            │       │
│  │                                                                    │       │
│  │  Spring Boot 3.4.4, Java 17, PostgreSQL, GCS Client              │       │
│  │                                                                    │       │
│  │  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────┐  │       │
│  │  │   Controllers    │  │   Services       │  │  Repositories  │  │       │
│  │  │                  │  │                  │  │                │  │       │
│  │  │ ApiController    │  │ TransactionSrv   │  │ JPA (Postgres) │  │       │
│  │  │ MailboxCtrl      │  │ GmailSyncSvc   │  │ Cloud Storage  │  │       │
│  │  │ ... (token auth) │  │ FinanceEngine    │  │ Cloud Tasks API  │  │       │
│  │  └──────────────────┘  └──────────────────┘  └────────────────┘  │       │
│  │                   ┌────────────────────────────────────────┐       │       │
│  │                   │       Cloud Run - Worker Service       │       │       │
│  │                   │   (Background imports, statement       │       │       │
│  │                   │    processing, Gmail sync, cleanup)    │       │       │
│  │                   └────────────────────────────────────────┘       │       │
│  └────────┬─────────────────────────────────────────────────────────┘       │
│           │ HTTPS /health, /api/v1/*                                      │
│           ▼                                                                 │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │                           Cloud SQL (PostgreSQL)                   │ │
│  │                         finance_tracker_ai                           │ │
│  │                                                                    │ │
│  │   ┌─────────────────────────────────────────────────────────┐    │ │
│  │   │  Tables (PostgreSQL dialect)                           │    │ │
│  │   │                                                         │    │ │
│  │   │  persons, accounts, transactions, categories            │    │ │
│  │   │  budgets, goals, investments, bills                   │    │ │
│  │   │  credit_cards, transaction_splits, tags               │    │ │
│  │   │  document_chunks, document_chunks_fts (tsvector)      │    │ │
│  │   │  statement_imports/rows, mailbox_connections          │    │ │
│  │   │  user_preferences, security_audit_events                │    │ │
│  │   └─────────────────────────────────────────────────────────┘    │ │
│  └────────┬────────────────────────────────────────────────────────┘ │
│           │ Cloud SQL Auth (IAM or password)                         │
│           ▼                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │  Google Cloud Storage                                              │ │
│  │  bucket: finance-documents-<project>                               │ │
│  │  - statement-uploads/  (bank PDFs, CSVs)                           │ │
│  │  - pdf-vault/         (encrypted bank PDFs)                         │ │
│  │  - ocr-temp/          (transient, auto-delete)                     │ │
│  │  Uniform bucket-level access, PUA disabled                         │ │
│  └────────────────────────────────────────────────────────────────────┘ │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────┐       │
│  │                       Cloud Tasks (optional)                         │       │
│  │  Queue: import-tasks                                              │       │
│  │  Queue: gmail-sync-tasks                                          │       │
│  │  Queue: scheduled-maintenance                                     │       │
│  └────────────────────────────────────────────────────────────────────┘       │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────┐       │
│  │                    Secret Manager                                   │       │
│  │  - APP_TOKEN_ENCRYPTION_KEY (AES-256-GCM)                          │       │
│  │  - APP_DOCUMENT_PASSWORD_KEY                                       │       │
│  │  - GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET                         │       │
│  │  - OPENROUTER_API_KEY                                              │       │
│  │  - APP_API_TOKEN (optional auth token)                             │       │
│  └────────────────────────────────────────────────────────────────────┘       │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────┐       │
│  │                   Cloud Logging + Monitoring                        │       │
│  │  - Logs exported to Cloud Logging                                  │       │
│  │  - Metrics via Cloud Monitoring                                    │       │
│  │  - Alerting for health checks                                      │       │
│  └────────────────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Gap Analysis Matrix

| Layer | Current | Required | Gap | Effort |
|---|---|---|---|---|
| **API** | `/api/v1/*` token-gated | Same | 0 | Done |
| **Auth** | Optional token (`none` default) | Mandatory for prod | Switch default to `token` | P0 |
| **Database** | SQLite file | Cloud SQL PostgreSQL | Create PG dialect, migrations, migration utility | P0 |
| **Storage** | Local `/app/data`, `/tmp` | Cloud Storage bucket | Build abstraction layer | P0 |
| **Background** | Inline/synchronous | Cloud Tasks + worker service | Add job queue endpoints, worker | P1 |
| **Secrets** | Env vars with defaults | Secret Manager | Replace all secrets, remove defaults | P0 |
| **HTTPS** | HTTP (localhost) | HTTPS with domain | Firebase Hosting TLS + domain | P1 |
| **Gmail OAuth** | HTTP redirect | Must use verified HTTPS domain | Update `GOOGLE_REDIRECT_URI` | P0 |
| **FTS5** | SQLite virtual table | PostgreSQL `tsvector` + GIN | Custom search layer | P2 |

---

## 4. Breaking Changes for Cloud Migration

| Change | Impact | Mitigation |
|---|---|---|
| SQLite → PostgreSQL | Different SQL dialect, types, sequences | Create parallel migration scripts in `db/migration/postgresql/` |
| Remove `AUTOINCREMENT` | Use `SERIAL` / `IDENTITY` | Map entity `@GeneratedValue` appropriately |
| SQLite `datetime()` functions | PostgreSQL `to_timestamp()` | Use JPA `@Convert` or native queries |
| FTS5 triggers | PostgreSQL `tsvector` triggers | Custom trigger function or pg_trgm |

---

## 5. Non-Breaking Inferences (Local Dev Preserved)

| Feature | Implementation |
|---|---|
| Local SQLite | Use `application.yml` (default profile) |
| Docker Compose | Continue for local development |
| `DB_MIGRATION_PATH` env | Choose `sqlite` or `postgresql` profile |

---

## 6. Key Files Requiring Modification

| File | Change |
|---|---|
| `application.yml` | Add `postgresql` profile; separate `db/migration/postgresql/` |
| `Dockerfile` | Optional: reduce size with distroless; keep Tesseract |
| `docker-compose.yml` | Remove hardcoded secrets; add `POSTGRES_*` vars |
| `src/main/java/com/financetracker/ai/config/SQLiteTextDateJdbcType.java` | Keep for SQLite profile |
| `src/main/java/com/financetracker/ai/config/SQLiteDialect.java` | Create `PostgreSQLDialect` wrapper |
| `frontend/src/services/http/client.ts` | No change (relative `VITE_API_BASE_URL`) |
| `frontend/nginx.conf` | Replace with `firebase.json` rewrites |