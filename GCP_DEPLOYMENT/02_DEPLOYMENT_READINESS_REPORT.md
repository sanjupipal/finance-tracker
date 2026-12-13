# 02 Deployment Readiness Report

**Date:** 2026-12-13  
**Status:** BLOCKED - Missing prerequisites and P0 blockers

---

## 1. Prerequisites Checklist

| Item | Status | Notes |
|---|---|---|
| **gcloud CLI** | ❌ Missing | Install: `curl https://sdk.cloud.google.com | bash` |
| **firebase CLI** | ❌ Missing | `npm install -g firebase-tools` |
| **Google Cloud SDK initialized** | ❌ | `gcloud auth login`, `gcloud config set project <PROJECT_ID>` |
| **Docker daemon running** | ❌ | Not available in sandbox (`docker compose ps` shows no containers) |
| **Local .env file** | ❌ Missing | Copy `.env.example` and populate secrets |
| **Disk space** | ⚠️ Low | 6GB free (need ~2GB for builds, DB dump, container images) |

---

## 2. P0 Deployment Blockers

### 2.1 Authentication Not Enforced
- **Current:** `app.auth.mode=none` (default) allows unauthenticated access
- **Impact:** All `/api/v1/*` endpoints are public
- **Action:** Set `APP_AUTH_MODE=token` and provide `APP_API_TOKEN` before deployment

### 2.2 SQLite Not Cloud-Compatible
- **Current:** `jdbc:sqlite:finance-tracker-ai.db` (local file)
- **Impact:** Cloud Run has ephemeral filesystem; no persistent storage
- **Action:** Create PostgreSQL variant (`db/migration/postgresql/`) + migration utility

### 2.3 No Cloud Storage Abstraction
- **Current:** Files written to `/tmp/` and `/app/data/`
- **Impact:** Statement uploads, OCR, document chunks will fail on Cloud Run
- **Action:** Build `FinancialDocumentStorage` interface with GCS implementation

---

## 3. P1 Production Readiness Gaps

### 3.1 Gmail OAuth HTTPS Required
| Requirement | Current | Needed |
|---|---|---|
| Redirect URI | `http://localhost:8080/api/v1/mailbox/callback` | `https://<YOUR_DOMAIN>/api/v1/mailbox/callback` |
| OAuth Consent Screen | Local dev credentials | Verified public application (or restricted scope) |
| Secret Storage | Env vars | Secret Manager (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) |

### 3.2 Token Encryption Key
```bash
# Generate new key (do NOT use the default in .env.example)
openssl rand -base64 32
```
- `APP_TOKEN_ENCRYPTION_KEY` must be 32+ bytes, Base64 or raw
- Current `.env.example` shows default key - **security risk**

### 3.3 Background Job Architecture
Current: Synchronous import/Gmail sync in HTTP thread  
Required: 
- `/api/v1/imports` → enqueue to Cloud Tasks → return job ID
- `/api/v1/imports/{id}` → check status
- Worker service (separate Cloud Run) processes jobs
- Use `statement_imports` and `import_batches` tables for tracking

---

## 4. Build Verification Status

| Component | Result |
|---|---|
| **Backend compile** | ✅ `bootJar` builds successfully |
| **Backend tests** | ✅ 57/57 tests PASS (offline) |
| **Checkstyle** | ✅ 0 violations |
| **Frontend tests** | ✅ 20/20 tests PASS |
| **Frontend lint** | ✅ ESLint PASS |
| **Frontend build** | ✅ Vite build PASS (224 modules) |
| **Docker compose config** | ✅ `docker compose config --quiet` PASS |

---

## 5. Docker Image Sizes

| Image | Size | Notes |
|---|---|---|
| Backend | 667MB | Java runtime + Tesseract |
| Frontend | 107MB | Node alpine + Nginx |
| Base (eclipse-temurin) | 636MB | JRE only |

**Optimization:** Consider distroless or scratch base for smaller attack surface.

---

## 6. Firebase Hosting Readiness

| Check | Status | Action |
|---|---|---|
| `firebase.json` | ❌ Missing | Create in project root |
| API rewrite rules | ❌ Missing | `"/api/**": { "host": "<BACKEND_SERVICE>.run.app" }` |
| SPA fallback | ✅ In `nginx.conf` | Ensure same in `firebase.json` |
| `VITE_API_BASE_URL` | ✅ Relative path | Use `/api/v1` in production |

---

## 7. Resource Requirements Estimate

| Component | Memory | CPU | Notes |
|---|---|---|---|
| Cloud Run Backend | 512-1024 MiB | 1 vCPU | Tesseract OCR heavy on first page |
| Cloud Run Frontend | 256 MiB | 0.5 vCPU | Static files |
| Cloud SQL PostgreSQL | db-f1-1 (1 vCPU, 1.7GiB) | Shared | SQLite equivalent |
| Cloud Storage | Bucket | N/A | 1GB initial for statements/docs |

---

## 8. Readiness Verdict

**Current State:** NOT READY FOR PRODUCTION  
**Next Actions:**
1. Install `gcloud` and `firebase` CLIs
2. Create `.env` from `.env.example` with real secrets
3. Set `APP_AUTH_MODE=token` 
4. Deploy SQLite locally for verification
5. Begin PostgreSQL dialect conversion
6. Create GCS storage abstraction

**Resume when:** gcloud CLI installed, Firebase project created, Secret Manager configured.