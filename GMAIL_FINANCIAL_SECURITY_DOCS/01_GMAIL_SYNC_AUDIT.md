# 01. Gmail Synchronization Audit

**Date:** 2026-12-13  
**Scope:** `GmailSyncService.java`, `MailboxService.java`, `GoogleOAuthClient.java`, `MailboxController.java`, `OAuthCallbackController.java`, `MailboxConnection.java`

---

## 1. Executive Summary

The existing Gmail integration successfully performs basic OAuth 2.0 authorization code exchange and persists AES-256-GCM encrypted `access_token` / `refresh_token` in `mailbox_connections`, **however** synchronization completeness, incremental cursoring, attachment ingestion, rate-limit resilience, and job telemetry have critical production gaps.

---

## 2. Verified Defects & Gaps

| # | Severity | Component / Line | Verified Finding | Production Impact |
|---|---|---|---|---|
| 1 | **CRITICAL** | `GmailSyncService.java:61, 93` | Hardcoded `maxResults = 100` in `users/me/messages` query and `allMessages.size() < 500` break condition inside pagination loop. | Mailboxes with > 500 financial emails are **silently truncated** and reported as successful syncs. |
| 2 | **CRITICAL** | `GmailSyncService.java` / `MailboxConnection.java:54` | `MailboxConnection` defines `history_id` (`VARCHAR(100)`), but **zero calls** exist to `gmail/v1/users/me/history` (`history.list`), `users/me/profile`, and `history_id` is never updated during `MailboxService.sync()`. | Every sync re-scans the same 30-day window from scratch (`newer_than:30d`), never handles `messagesAdded` / `messagesDeleted` / label changes incrementally, and cannot recover from `404` stale `historyId`. |
| 3 | **CRITICAL** | `GmailSyncService.java:186` / `MailboxService.java:247` | `GmailSyncService.collectParts(...)` extracts filenames into `List<String> attachments`, **never calls** `users/me/messages/{id}/attachments/{attachmentId}`, and `MailboxService.sync()` ignores `d.attachments()` completely. | PDF bank statements, credit card e-statements, CSV/XLSX/OFX files arriving by email are **never downloaded, decrypted, or ingested**. |
| 4 | **HIGH** | `GmailSyncService.java:125, 186` | `collectParts(...)` drops HTML (`text/html`) whenever `text/plain` is non-empty, misses attachments whose metadata sits in `part.path("body").path("data")` or without top-level `filename`, and only traverses recursively without normalizing multipart alternatives/mixed edge cases. | Banks sending concise plain-text boilerplate + full transaction tables inside HTML emails lose the actual amounts/merchants/balances. |
| 5 | **HIGH** | `GmailSyncService.java:274` | `decodeBase64Url(...)` falls back to returning the raw encoded Base64 string on decode failure instead of handling unpadded Base64URL (`Base64.getUrlDecoder()` safely without throwing on missing padding or whitespace). | Garbled ciphertext strings pollute `raw_messages` and `financial_source_documents`. |
| 6 | **HIGH** | `GmailSyncService.java:35, 78, 212` | `HttpClient.newHttpClient()` has no connect timeout or per-request timeout, zero backoff/jitter/retry on HTTP `429` / `500` / `503`, and sequential unthrottled `messages.get` per ID without batch/rate protection or `Retry-After` handling. | Rate limits or transient Gmail outages abort the whole sync mid-page without saving checkpoint state. |
| 7 | **HIGH** | `MailboxService.java:210-250` | No `gmail_sync_jobs` or per-message persistence table (`email_messages` / `email_attachments`). `MailboxService.sync()` returns only an in-memory map `{fetched, imported, status}` without durable job history, scanned/ignored/duplicate/failed counts, pause/resume, or failed-message retry. | Users cannot audit what Gmail read, why messages were skipped, or retry transient/password-blocked attachments. |
| 8 | **MEDIUM** | `MailboxService.java:247` & `RuleEngine.java` | Every financial email is dumped into `importService.importMessages("GMAIL_SYNC:GMAIL", List.of(cleanContent), doc.getId(), d.internalDate())`, routing emails through an SMS regex engine (`SmsPatterns`). | Multi-amount emails, HTML alerts, card bills vs payments, and sender domains are mishandled. |
| 9 | **MEDIUM** | `GmailSyncService.java:19` | Default search query excludes categories like `salary`, `credit card`, `interest`, `refund`, `reversal`, `EMI`, `NACH`, `IMPS`, `RTGS`, `ATM`, `statement`, `cashback`, and uses `newer_than:30d` even when full backfill is requested. | Historical backfill and specific transaction alert classes can be missed. |

---

## 3. Target Remediation Architecture

1. **Full Sync & Pagination**: Use `maxResults=500`, paginate `nextPageToken` with zero artificial 500-message cap (chunked DB commits per 50–100 messages so long syncs never drop progress and SQLite WAL locks stay brief).
2. **Incremental `historyId` Sync**: Fetch initial `historyId` from `users/me/profile` after Full Sync; use `users/me/history?startHistoryId=...&maxResults=500` on incremental runs; handle `messagesAdded`, `messagesDeleted`, `labelsAdded`/`labelsRemoved`; catch HTTP `404` stale cursor and automatically trigger Full Sync recovery.
3. **Attachment Acquisition**: Recursively inspect MIME trees (`multipart/mixed`, `multipart/alternative`, `multipart/related`, `message/rfc822`), fetch external attachment payloads via `users/me/messages/{id}/attachments/{attachmentId}` (plus inline `body.data`), validate signatures via `FileValidationService`, persist `email_attachments`, and feed into `StatementImportService` + Bank PDF Password Vault.
4. **Resilience & Observability**: Bounded `HttpClient` timeouts, exponential backoff + jitter on `429/500/503` (honoring `Retry-After`), batch throttling (max 50 concurrent/batch unit), durable `gmail_sync_jobs` + `email_messages` + `email_attachments` tracking, pause/resume/retry endpoints.
