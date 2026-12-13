# 09. Gmail Synchronization & Attachment Architecture

**Date:** 2026-12-13

---

## 1. End-to-End Sync Architecture

```text
MailboxService.sync(mode, maxPagesOverride)
   ├── Resolve MailboxConnection (OAuth tokens AES-256-GCM decrypted via APP_TOKEN_ENCRYPTION_KEY)
   ├── Create durable GmailSyncJob (status = RUNNING, syncType = FULL | INCREMENTAL | STALE_RECOVERY | RETRY_FAILED)
   ├── If valid connection.historyId AND mode == INCREMENTAL:
   │     ├── Call users/me/history?startHistoryId=...&maxResults=500 across all nextPageToken pages
   │     ├── Handle messagesAdded (queue fetch), messagesDeleted (mark deleted/reconcile), label changes
   │     └── On HTTP 404 (stale historyId): switch job to STALE_RECOVERY and run Full Sync
   ├── If Full Sync / Backfill / Stale Recovery:
   │     ├── Call users/me/messages?q=...&maxResults=500 across EVERY nextPageToken (NO 500 cap)
   │     └── Capture baseline latest historyId from users/me/profile
   ├── Throttled Batch Fetching (<= 50 requests/batch chunk + exponential backoff & jitter on 429/500/503)
   ├── For each fetched MessagePayload:
   │     ├── Recursive MIME tree walk (text/plain + text/html -> clean table text + inline/external attachment refs)
   │     ├── Persist idempotent EmailMessage record (connection_id + gmail_message_id unique)
   │     ├── Process email text via FinancialEmailIntelligenceEngine -> high/med/low confidence -> TransactionIngestionWriter
   │     └── For each eligible attachment (PDF, CSV, XLS, XLSX, OFX, QFX, MT940, CAMT.053):
   │           ├── Download payload via users/me/messages/{msgId}/attachments/{attId} (unpadded base64url safe)
   │           ├── Validate magic bytes + size via FileValidationService
   │           ├── Check SHA-256 against email_attachments & statement_imports (skip duplicate file)
   │           ├── Attempt PDF unlock via BankPdfPasswordVaultService (in-memory only, lockout-guarded)
   │           └── Stage & commit via StatementImportService -> StatementCommitService
   └── Persist GmailSyncJob counters, update MailboxConnection.historyId & lastCheckpointAt
```

## 2. Key Reliability Guarantees

- **Zero Silent Truncation**: Every `nextPageToken` page (whether 1, 500, 501, 1,000, or 5,000+ messages) is traversed.
- **Pause / Resume / Partial Recovery**: Checkpoints commit per batch window; transient rate limits retry with jittered exponential backoff; permanently failed single messages/attachments are recorded in `email_messages` / `email_attachments` with `retry_count` so a Retry endpoint reprocesses only failures without re-scanning healthy emails.
- **Invalid Credentials Guard**: On `401` refresh failure (`invalid_grant`), immediately transitions connection to `NEEDS_REAUTH` without infinite retries.
