# 04. Application, Token Vault, RAG & Container Security Audit

**Date:** 2026-12-13  
**Scope:** `ApiTokenAuthFilter.java`, `SecurityHeadersFilter.java`, `CorsConfig.java`, `TokenCryptoService.java`, `GlobalExceptionHandler.java`, `DocumentIndexingService.java`, `QueryIntentRouter.java`, `FinancialAssistantService.java`, `Dockerfile`, `nginx.conf`, `application.yml`

---

## 1. Security Findings Inventory

| ID | OWASP Category | Severity | File / Component | Finding & Risk |
|---|---|---|---|---|
| SEC-01 | Secrets Management | **CRITICAL (Gap)** | `TokenCryptoService.java` / New Vault Requirement | OAuth tokens use `APP_TOKEN_ENCRYPTION_KEY` (`enc:v1:...`). There is **no separate** `APP_DOCUMENT_PASSWORD_KEY` yet for bank/card PDF statement passwords, and no key-version rotation mechanism (`re-encrypt` helper). Sharing one key across OAuth tokens and banking PDF passwords violates key-domain separation. |
| SEC-02 | API1 BOLA / Ownership | **HIGH** | REST Controllers / Services | `app.auth.mode` defaults to `none` (local single-household mode), and when `personId` / `connectionId` / `statementId` / `transactionId` parameters are accepted, there is no unified ownership / tenant verification guard (`OwnershipGuard`) preventing cross-person access or accidental bulk mutation when scoped per person/owner. |
| SEC-03 | API2 / Misconfiguration | **MEDIUM** | `GoogleOAuthClient.java` & `GmailSyncService.java` | `HttpClient.newHttpClient()` lacks explicit connect/request timeouts, exposing worker threads to slow-loris / hung upstream sockets. |
| SEC-04 | Security Misconfig | **MEDIUM** | `SecurityHeadersFilter.java` | Backend sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store`, but **does not set** `Content-Security-Policy` or `Strict-Transport-Security` (when `X-Forwarded-Proto=https` / TLS active). Also `server.error` / exception messages must guarantee zero token/password/SQL/path leakage. |
| SEC-05 | A03 / Prompt Injection | **MEDIUM** | `DocumentIndexingService.java`, `GmailSyncService` | `DocumentIndexingService.sanitizeUntrustedText` strips `<script>`, hidden CSS (`display:none`, `opacity:0`), `</untrusted_evidence>` tags, and invisible Unicode controls, which is strong; **however**, Gmail HTML emails need structured table extraction before stripping tags, and prompt templates / LLM classifiers on email bodies must strictly wrap untrusted content in injection-resistant delimiters and forbid any amount/date override from LLM output. |
| SEC-06 | File Upload / XXE / DoS | **LOW-MED** | `FileValidationService.java` & `StatementParserRegistry` | `FileValidationService` enforces 15 MB, magic bytes, ZIP-bomb ratios; **however**, we must explicitly verify XML/OFX/CAMT.053 parsing disables external entities (XXE `DOCTYPE`/`ENTITY` prevention), PDFBox disables JS/action execution, and CSV export (`ExportService`) neutralizes formula injection (`=`, `+`, `-`, `@`). |
| SEC-07 | Container Security | **MEDIUM** | `Dockerfile` | Backend runtime container runs as `root` (no non-root `USER` directive in `Dockerfile`). Running Spring Boot + Tesseract as `root` increases blast radius if a PDF/OCR parser CVE is exploited. |
| SEC-08 | API4 Rate Limiting | **MEDIUM** | `StatementImportController`, Vault endpoints | No failed-password attempt tracking / throttling on PDF decryption or password vault verification endpoints, nor per-endpoint sensitivity rate guards. |

---

## 2. Hardening Requirements Mapped to Remediation

1. **Dedicated Password Vault Crypto**: `DocumentPasswordCryptoService` using **only** `APP_DOCUMENT_PASSWORD_KEY` (never falling back silently in production or reusing `APP_TOKEN_ENCRYPTION_KEY`), AES-256-GCM with fresh 12-byte `SecureRandom` IV per encryption, `v1` key-version prefix (`pwd:v1:<iv>:<cipher>`), HKDF-SHA256 domain separation, `char[]` clearing best-effort, and key-rotation service endpoint.
2. **Strict Secret Masking**: Entity `toString()` omits secret fields; API DTOs return `hasPassword=true`, `maskedHint="****"`, `keyVersion`, `mode`, `lastStatus` — **never** ciphertext or plaintext. Startup/health/errors redact secret patterns cleanly.
3. **API & Ownership Hardening**: Implement `OwnershipGuard` validating person/connection/vault scoping on all new & sensitive APIs; configure XXE-hardened XML factories across CAMT/OFX parsers; add failed PDF attempt lockout; add CSP + conditional HSTS headers in `SecurityHeadersFilter`; harden `ExportService` CSV formula escaping; add non-root user (`appuser`) in `Dockerfile` (ensuring `/app/data` permissions remain clean for SQLite WAL volumes).
4. **Prompt Injection Defense**: Fence all Gmail email subjects/senders/bodies before any LLM fallback, enforce strict schema checks where LLM cannot alter extracted numbers/dates/IBANs, and strip invisible chars + hidden CSS prior to RAG indexing.
