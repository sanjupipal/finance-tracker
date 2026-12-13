# 12. API, Web, File, RAG & Container Security Hardening Design

**Date:** 2026-12-13

---

## 1. Hardening Controls

1. **Object-Level Ownership Guard (`OwnershipGuard`)**:
   - Validates `personId` / owner linkage when operating on `MailboxConnection`, `BankPdfPasswordConfig`, `StatementImport`, `EmailMessage`, and `EmailAttachment`. Emits `security_audit_events` for vault CRUD, unlock failures, OAuth connects/revokes, and rejected access attempts.
2. **XML / XXE & Document Parser Safety**:
   - Disable `DOCTYPE`, external general entities, and external parameter entities in any XML parser (`CAMT.053` / `OFX` XML parsing).
   - Keep `FileValidationService` magic-byte checks, 15 MB size cap, `ZipSecureFile` inflate-ratio (`0.01`) & entry-size (`50 MB`) bounds, and filename sanitization.
   - Keep PDFBox processing bounded (`max-pages=250`), non-interactive, with zero JS execution.
3. **Export CSV / Formula Injection Neutralization (`ExportService` / downloads)**:
   - Prefix dangerous leading formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`) when exporting CSV/text reports.
4. **Web & HTTP Security (`SecurityHeadersFilter`, `CorsConfig`, `HttpClient`)**:
   - Add `Content-Security-Policy`, conditional `Strict-Transport-Security` (when HTTPS / `X-Forwarded-Proto: https`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`, `Cache-Control: no-store` for `/api/*`.
   - Enforce bounded connect (10s) and request (30s) timeouts on Google OAuth & Gmail API `HttpClient` calls.
5. **RAG & Prompt Injection Containment**:
   - Fence untrusted email/attachment content cleanly in AI prompts and verify numerical outputs strictly against deterministic DB extractions via `NumericGroundingVerifier` and evidence match checks.
6. **Least-Privilege Container (`Dockerfile`)**:
   - Create dedicated non-root system user `appuser` (`uid=10001`) in runtime image, owning `/app` & `/app/data` so SQLite WAL writes succeed without root privileges.
7. **Secret Leakage Protection**:
   - Never return raw stack traces, SQL strings, token strings, `APP_TOKEN_ENCRYPTION_KEY`, `APP_DOCUMENT_PASSWORD_KEY`, or PDF passwords from REST endpoints or SLF4J error logs.
