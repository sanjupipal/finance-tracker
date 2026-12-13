# 05 Security Audit Report

**Date:** 2026-12-13  
**Audited By:** Claude Code security reviewer  
**Scope:** Backend Spring Boot, Frontend React, Docker, deployment config

---

## 1. Findings Summary

| Severity | Count | Description |
|---|---|---|
| **P0** | 3 | Critical: Defaults expose secrets, auth off by default, production needs secrets |
| **P1** | 4 | High: CORS too permissive, no CSRF, no rate limiting, Gmail OAuth scope |
| **P2** | 3 | Medium: Static CSP, no CORS pre-flight logging, no audit log export |

---

## 2. P0 Critical Issues

### 2.1 Hardcoded Fallback Secrets (RESOLVED in code but defaults remain in `.env.example`)

**File:** `.env.example`

```env
APP_TOKEN_ENCRYPTION_KEY=NeUBkvn38k5wN4gFKWuYm7lpmlbY9o7hAnLDPYP5pww=
```

**Risk:** Default encryption key is committed in repository. If user copies `.env.example` without changing, all OAuth tokens encrypt with known key.

**Action Required:**
- Remove default value from `.env.example`
- Document key generation: `openssl rand -base64 32`
- Add pre-deploy check: ensure `APP_TOKEN_ENCRYPTION_KEY` is set and differs from default

---

### 2.2 Authentication Disabled by Default

**File:** `src/main/java/com/financetracker/ai/config/ApiTokenAuthFilter.java:26`, `application.yml:59`

```java
@Value("${app.auth.mode:none}") String authMode
```

**Risk:** Default `none` = no authentication. Any public Cloud Run service would expose all financial data.

**Action Required:**
- Change default: `@Value("${app.auth.mode:token}")`
- Or fail startup if `token` mode in production profile
- Document: production deployment requires `APP_API_TOKEN` secret

---

### 2.3 Hardcoded OAuth Client in `.env.example`

**File:** `.env.example:38-39`

```env
GOOGLE_CLIENT_ID=<REDACTED-CLIENT-ID>
```

**Risk:** Development OAuth client ID exposed. Client secret has default too.

**Action Required:**
- Remove hardcoded values
- Must register new OAuth client for production domain (Firebase Hosting + Cloud Run)
- Use Secret Manager for both values

---

## 3. P1 High Issues

### 3.1 CORS Allows All Configurations

**File:** `src/main/java/com/financetracker/ai/config/CorsConfig.java:20`

```java
String origins = allowedOrigins != null && !allowedOrigins.trim().isEmpty()
    ? allowedOrigins
    : "http://localhost:5173,http://localhost:3000,...";
```

**Risk:** If `APP_CORS_ALLOWED_ORIGINS` is empty or set to `*`, all origins allowed. No wildcard syntax support.

**Action Required:**
- Production must set: `APP_CORS_ALLOWED_ORIGINS=https://your-domain.web.app,https://www.your-domain.web.app`
- Add validation: reject `*` or wildcard patterns in production config
- Consider origin whitelist validation

---

### 3.2 No CSRF Protection

**Status:** No `CsrfFilter`, no `DoubleSubmitCookie` or synchronizer token.

**Risk:** State-changing endpoints (`POST /api/v1/*`) vulnerable to cross-site request forgery if auth mode uses cookies.

**Context:** Token auth (`X-Api-Key` or `Authorization: Bearer`) is not cookie-based, so CSRF less critical. However, if session auth is added later, CSRF will be required.

**Recommendation:** Document this limitation; add CSRF when session auth is implemented.

---

### 3.3 No Rate Limiting

**Status:** No `Bucket4j`, `RedisRateLimiter`, or similar.

**Risk:** Brute-force token attacks, import endpoint abuse, Gmail API quota exhaustion.

**Recommendation:**
- Add Cloud Run request-level rate limits via `nginx.conf` or Cloud Armor
- Or integrate `Bucket4j` with in-memory store (simple)

---

### 3.4 Gmail OAuth Scope

**File:** `GmailSyncService.java` (search for `gmail.readonly`)

**Current Scope:** `https://www.googleapis.com/auth/gmail.readonly`

**Status:** Minimal read-only scope. Correct for financial email ingestion.

**Production Requirement:** For "Desktop application" type, Google requires verification if using sensitive scopes or exceeding 100 users. `gmail.readonly` is **not** restricted, so no Google verification required.

**Action:** Document scope in deployment docs; ensure production OAuth consent screen uses correct URL.

---

## 4. P2 Medium Issues

### 4.1 Content-Security-Policy in nginx.conf

**File:** `frontend/nginx.conf:47`

```nginx
Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'..."
```

**Risk:** `'unsafe-inline'` allowed for styles. This enables XSS if attacker injects `<style>` tag.

**For Firebase Hosting:** Implement via `firebase.json` or separate header config.

### 4.2 No Audit Log Export

**File:** `src/main/java/com/financetracker/ai/service/SecurityAuditService.java`

**Status:** Events are saved to `security_audit_events` table, accessible via `/api/v1/security/events`.

**Risk:** No integration with Cloud Logging; alerts not possible.

**Recommendation:** Add logger integration to stream security events to Cloud Logging.

---

### 4.3 Secret Masking in Logs

**Review:** Checked log statements across codebase — no credential dumping found. `SecurityHeadersFilter`, `GlobalExceptionHandler` do not log request bodies.

**Status:** ✅ Good practice followed

---

## 5. Compliance & Data Protection

### 5.1 Financial Data
- **Encryption at rest:** OAuth tokens via AES-256-GCM (`TokenCryptoService`)
- **PII in DB:** Names, accounts, transactions — consider GDPR compliance
- **Backups:** SQLite file backup; PostgreSQL will use Cloud SQL automated backups

### 5.2 Secret Management
| Secret | Environment | Required Action |
|---|---|---|
| `APP_TOKEN_ENCRYPTION_KEY` | Env | Move to Secret Manager |
| `APP_DOCUMENT_PASSWORD_KEY` | Env | Move to Secret Manager |
| `GOOGLE_CLIENT_ID` | Env | Move to Secret Manager |
| `GOOGLE_CLIENT_SECRET` | Env | Move to Secret Manager |
| `OPENROUTER_API_KEY` | Env | Move to Secret Manager |
| `APP_API_TOKEN` | Env | Move to Secret Manager |

---

## 6. Security Recommendations for GCP Deployment

1. **Cloud Run IAM:**
   - Create dedicated service account
   - Grant `Secret Manager Secret Accessor` role
   - Grant `Storage Object Viewer` / `Object Admin` for document bucket
   - Grant `Cloud SQL Client` role

2. **Secret Manager:**
   ```bash
   gcloud secrets create app-token-encryption-key --replication-policy automatic
   gcloud secrets create google-client-secret --replication-policy automatic
   # ... etc
   ```

3. **HTTPS:**
   - Firebase Hosting provides managed SSL
   - Cloud Run: add managed certificate via `gcloud run domain-mappings create`

4. **Health Check:**
   - Current `/api/v1/health` only checks DB
   - Consider adding storage and AI health checks

---

## 7. Security Test Plan

| Test | Status | Action |
|---|---|---|
| Token auth bypass | ✅ Tested (filter properly rejects) | Verify with `--mode=token` |
| CORS pre-flight | ✅ Verified via `CorsConfig` | Test with Firebase domain |
| OAuth flow | ✅ Tested locally | Validate production callback |
| XSS via CSP | ⚠️ `'unsafe-inline'` in style-src | Remove for production |
| CSRF | N/A (token auth) | Document limitation |