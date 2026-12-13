# 03. Email Attachment Extraction & PDF Ingestion Audit

**Date:** 2026-12-13  
**Scope:** `GmailSyncService.java`, `MailboxService.java`, `StatementImportService.java`, `FileValidationService.java`, `PdfDigitalStatementParser.java`

---

## 1. Current State Summary

The manual upload path (`POST /api/v1/statements/upload`) already runs through a robust multi-stage engine (`FileValidationService` -> `StatementParserRegistry` -> `PdfDigitalStatementParser` / `PdfOcrFallbackParser` / `SpreadsheetStatementParser` / `OfxQfxStatementParser` / `Mt940CamtStatementParser` -> `StatementDedupService` -> `StatementReconciliationService` -> `StatementCommitService`).

**However, Gmail sync is completely disconnected from that engine:**

1. `GmailSyncService.collectParts(...)` only records `part.path("filename").asText("")` when it detects `application/pdf` or `.csv`/`.xls`/`.xlsx`, ignoring inline `body.data` payloads and ignoring `attachmentId`.
2. `GmailSyncService.fetchAttachmentBytes(messageId, attachmentId)` **does not exist**.
3. `MailboxService.sync()` never inspects attachment formats, never invokes `FileValidationService` on attachments, never attempts decryption via `BankPdfPasswordConfig`, and never invokes `StatementImportService`.
4. HTML-only statements, inline EML/CSV attachments, and multi-attachment emails (e.g., cover PDF + password hint in body + summary XLSX) are silently ignored.
5. `GlobalExceptionHandler.java` returns `422` `PdfPasswordException` cleanly for interactive uploads, but Gmail background sync needs structured **durable attachment states** (`PENDING`, `DECRYPTED_AND_STAGED`, `IMPORTED`, `PASSWORD_REQUIRED`, `PASSWORD_FAILED`, `DUPLICATE_FILE`, `UNSUPPORTED`, `FAILED`) so a password-protected PDF does not crash the entire Gmail sync batch.

---

## 2. Attachment Pipeline Integration Plan

- Extract a clean byte-level entry point `StatementImportService.stageBytes(...)` alongside `uploadAndStage(MultipartFile, ...)` so Gmail attachments undergo identical:
  - Magic-byte signature & size validation (`FileValidationService`, 15 MB default limit, ZIP-bomb checks for `.xlsx`).
  - SHA-256 idempotency check against `statement_imports` & `email_attachments` so re-syncing the same email or uploading the exact same PDF twice never re-stages or duplicates transactions.
  - Password unlock pipeline:
    1. Try empty password (unencrypted PDF).
    2. Look up active encrypted `BankPdfPasswordConfig` entries matching detected bank / sender / account / card for that owner.
    3. Try user-saved decrypted password **in memory only** (`char[]`/short-lived `String`, never logged, never stored on disk).
    4. Track `failed_attempts` & enforce exponential/max-attempt lockout per config/document so wrong templates aren't hammered endlessly.
    5. On `PASSWORD_REQUIRED` / `PASSWORD_INCORRECT`, persist `email_attachments.status = PASSWORD_REQUIRED` and allow instant retry from Settings / Review UI once the user saves the correct password!
  - Full transaction deduplication across Gmail alert email (`raw_messages`/`transactions`) + attached PDF statement (`statement_import_rows`/`transactions`) via UTR / RRN / UPI Ref / date+amount+normalized narration in `StatementDedupService` & `TransactionIngestionWriter`, preserving provenance in `source_transaction_evidence`.
