# 01 Existing Implementation Audit

**Audit Date:** 2026-12-13  
**Audited By:** Claude Code (automated)  
**Source Root:** `/home/sanju/Desktop/Fnc-app`

---

## 1. Repository Status

| Item | Value |
|------|-------|
| Branch | `main` (ahead 11 of origin/main) |
| Uncommitted/Untracked | `?cache=shared` file, `GCP_DEPLOYMENT/` (being written by this audit), `code/`, `scripts/__pycache__/`, `vscode_cli.tar.gz` |
| SQLite DB | `finance-tracker-ai.db` (7.1 MB, verified accessible) |
| Build Cache | `build/`, `.gradle/`, `frontend/dist/` present |

---

## 2. Backend Implementation

### 2.1 Core Stack
- **Java:** 17.0.21.1 (OpenJDK)
- **Spring Boot:** 3.4.4
- **Gradle:** 8.14.5, `checkstyle 10.12.5`, `JaCoCo 0.8.11`
- **Persistence:** SQLite JDBC 3.45.1.0, Flyway, dual JPA + JdbcTemplate

### 2.2 Build Outputs
- `bootJar:` produces `build/libs/*.jar`
- Multi-stage Dockerfile: builder → eclipse-temurin:17-jre-jammy runtime
- Non-root `appuser` (uid 10001), Tesseract 4.1.1 included

### 2.3 Key Controllers
| Controller | Endpoint | Auth | Notes |
|---|---|---|---|
| `HealthController` | `GET /api/v1/health` | Public | DB liveness check |
| `RootController` | `GET /` | Public | Service discovery |
| `ApiTokenAuthFilter` | All `/api/**` | Optional (`app.auth.mode=token`) | Token auth gate |
| `OAuthCallbackController` | `/callback`, `/api/v1/mailbox/callback` | Public | Gmail OAuth 2.0 flow |
| `CreditCardController` | `/api/v1/credit-cards/*` | Token auth | Uses DTOs |
| `MailboxController` | `/api/v1/mailbox/*` | Token auth | Gmail sync actions |

### 2.4 Security Features
| Component | Status |
|---|---|
| `ApiTokenAuthFilter` | ✅ Implemented (off by default) |
| `SecurityHeadersFilter` | ✅ X-Frame-Options, CSP, HSTS, X-Content-Type |
| `CorsConfig` | ✅ configurable via `app.cors.allowed-origins` |
| `OwnershipGuard` | ✅ BOLA protection for household-scoped resources |
| `SecurityAuditService` | ✅ Audits OAuth token changes, key rotations |

### 2.5 AI Providers
- **Default:** `openrouter` → `https://openrouter.ai/api/v1`
- **Alternative:** `opencode` → `http://host.docker.internal:4096`, tools disabled
- **Offline:** `AI_PROVIDER=none`

---

## 3. Frontend Implementation

### 3.1 Core Stack
- **React:** 19.3.0
- **TypeScript:** 5.9.3  
- **Vite:** 8.3.2 (no dev server, only build)
- **Vitest:** 4.1.11
- **TanStack Query:** 5.102.8
- **Zod:** 4.6.5

### 3.2 Build Verification
```
npm test      → 5 files, 20 tests PASS
npm run lint  → PASS
npm run build → PASS (224 modules, 664KB JS, 22KB CSS)
```

### 3.3 HTTP Client (`frontend/src/services/http/client.ts`)
- All API calls through centralized `getJson`, `postJson`, `patchJson`, `deleteVoid`, `postForm`
- `credentials: 'same-origin'`
- Token from `sessionStorage` → `X-Api-Key` header or `Authorization: Bearer`
- `API_ROOT = VITE_API_BASE_URL || ''` (empty = same origin for Firebase)

### 3.4 Routing
- Nested under `<AppShell />`, 13 routes: `/`, `/dashboard`, `/transactions`, `/mailbox`, `/credit-cards`, `/subscriptions`, `/import`, `/review`, `/investments`, `/goals`, `/assistant`, `/settings`, `/budget`
- `vite.config.ts` proxy: `/api`, `/assistant` → `{VITE_BACKEND_ORIGIN}` (dev)
- `nginx.conf` SPA fallback + `/api/**` → `http://backend:8080`

---

## 4. Database Schema (Flyway V1..V20)

| Migration | Table | Key Features |
|---|---|---|
| V1 | `persons`, `accounts`, `transactions`, `categories` | Base ledger |
| V3-V4 | `transactions.tx_date` | Canonical `'YYYY-MM-DD HH:MM:SS'` |
| V7 | `chat_messages`, `chat_conversations` | Epoch timestamps |
| V9 | `budgets` | Budget table |
| V12 | `credit_cards` | Linked to accounts |
| V14 | `transaction_splits`, `tags`, `duplicate_candidates` | Multi-split, dedup |
| V15 | `document_chunks`, `document_chunks_fts` | SQLite FTS5 (excluded from JPA) |
| V18 | `statement_imports`, `statement_import_rows` | Statement ingestion engine |
| V19 | `mailbox_connections` | OAuth token storage (encrypted) |
| V20 | `user_preferences`, `household_preferences`, `security_audit_events` | Settings/Preferences/Security |

**SQL Dialect Features Used:**
- SQLite-specific: `fts5`, `typeof`, `datetime(unixepoch)`, `PRAGMA journal_mode=WAL`
- `AUTOINCREMENT` on `sqlite_sequence`
- `DEFAULT CURRENT_TIMESTAMP`

---

## 5. Gmail Integration Status

### 5.1 OAuth Flow
- **Client ID/Secret:** Configured via `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` env vars
- **Redirect URI:** `GOOGLE_REDIRECT_URI` → `http://localhost:8080/api/v1/mailbox/callback` (development)
- **Scopes:** `https://www.googleapis.com/auth/gmail.readonly`
- **State validation:** 600s TTL, prevents replay attacks

### 5.2 Token Management
- `TokenCryptoService`: AES-256-GCM encryption using `APP_TOKEN_ENCRYPTION_KEY`
- `EncryptedTokenConverter`: JPA `@Converter` for transparent encryption at rest
- `GmailSyncService`: History ID incremental sync with 404 stale fallback
- Token refresh via `GmailSyncCoordinator` before each sync

### 5.3 Import Pipeline
- `HttpGmailApiTransport`: Paginated fetch (maxResults=500), exponential backoff for 429/5xx
- Email MIME parsing → `FinancialSourceDocument` → transaction candidates
- Deduplication via `duplicate_candidates` table

### 5.4 P0 Blocker for Production
- **HTTPS Required:** Gmail OAuth requires production HTTPS on `https://<domain>/api/v1/mailbox/callback`
- **Secret Management:** `GOOGLE_CLIENT_SECRET` and `APP_TOKEN_ENCRYPTION_KEY` must be in Secret Manager
- **Cloud Run Auth:** Gmail API requires verified OAuth consent screen (unrestricted scope)

---

## 6. Storage Dependencies

| Component | Local Path | Cloud Compatible |
|---|---|---|
| SQLite DB | `/app/data/finance-tracker-ai.db` | ❌ Replace with Cloud SQL PostgreSQL |
| PDF Password Vault | In `mailbox_connections.encrypted_data` | ✅ Encrypted blob works |
| Statement Uploads | `/tmp/` + `FinancialSourceDocument` | ⚠️ Temp files need GCS abstraction |
| OCR Temp Files | `/tmp/tesseract-*` | ⚠️ Ephemeral FS breaks on scale-to-zero |

**No `FinancialDocumentStorage` abstraction exists.** All file reads/writes are local filesystem.

---

## 7. Background Processing

### 7.1 Current Model
- **Import:** Synchronous in HTTP request thread
- **OCR:** Uses `CompletableFuture.supplyAsync` for Tesseract
- **Gmail Sync:** Can run async via separate call, but no job queue

### 7.2 Cloud Run Implications
- Request timeout: 60 minutes max, but Cloud Run kills idle containers
- Long-running imports must use **Cloud Tasks** → **worker Cloud Run service**
- Current design: No `Async` annotation on import endpoints; all work inline

**P0 for GCP:** Extract background jobs into `worker` service with Cloud Tasks queue.

---

## 8. Authentication & Authorization

| Feature | Implementation |
|---|---|
| Session Auth | ❌ None (Spring Security absent) |
| Token Auth | ✅ `app.auth.mode=token`, `X-Api-Key` or `Bearer` header |
| Per-User/Per-Household | ❌ Single household; `personId` in ownership guard only |
| CSRF | ❌ Not implemented (no state mutation without token) |
| Rate Limiting | ❌ None |

---

## 9. Known Issues

| ID | Issue | Status |
|---|---|---|
| ISS-005 | `@MockBean` deprecated in `DashboardServiceTest` | Open (tests pass) |
| ISS-007 | Docker daemon unavailable in sandbox; live OAuth/LLM requires runtime credentials | Open |

---

## 10. P0-P3 Findings Summary

| Severity | Finding | Cloud Impact |
|---|---|---|
| **P0** | No auth by default (`APP_AUTH_MODE=none`) | Public exposure of financial data |
| **P0** | SQLite file database | Not managed by Cloud SQL; no HA/scale |
| **P0** | No Cloud Storage abstraction | Local FS breaks on Cloud Run |
| **P1** | Gmail OAuth needs HTTPS | Production callback domain required |
| **P1** | Secrets in `.env.example` with defaults | `APP_TOKEN_ENCRYPTION_KEY` has fallback value |
| **P1** | Import/Gmail sync sync in HTTP thread | Must decouple for Cloud Run |
| **P2** | `V15` FTS5 not PostgreSQL-compatible | Need `tsvector` + GIN for PG |
| **P2** | No `gcp` CLI available | Cannot run `gcloud`, `firebase` locally |
| **P3** | Disk 96% full | ~6GB free for new containers/DB |