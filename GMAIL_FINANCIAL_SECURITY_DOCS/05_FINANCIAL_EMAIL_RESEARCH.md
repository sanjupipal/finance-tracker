# 05. External Financial Email, Sync & Security Standards Research

**Date:** 2026-12-13  
**Purpose:** Ground Gmail synchronization, canonical transaction semantics, Indian banking alert conventions, and security hardening in official specifications.

---

## 1. Gmail API Synchronization & Attachment Best Practices

- **Official Guides**: Google Workspace Gmail API Sync (`developers.google.com/workspace/gmail/api/guides/sync`), `users.messages.list`, `users.messages.get`, `users.messages.attachments.get`, and `users.history.list`.
- **Key Adopted Standards**:
  1. **Mandatory Full Pagination**: `messages.list` returns message/thread stubs up to `maxResults=500`. Complete backfill must iterate `nextPageToken` until `null`/`empty` with no arbitrary 500-message cap.
  2. **Cursor Baseline via `users.getProfile`**: Establish the initial `historyId` from `users/me/profile` rather than guessing from an older message ID.
  3. **Incremental Sync via `users.history.list`**: Consume `messagesAdded`, `messagesDeleted`, `labelsAdded`, `labelsRemoved` across all history pages. Never treat `historyId` as consecutive integers or increment manually.
  4. **Stale Cursor Recovery (`404 Not Found`)**: Google retains history typically ~1 week (sometimes hours on active mailboxes). An HTTP `404` from `history.list` **must** automatically reset cursor state and trigger a safe full sync + new `profile.historyId`.
  5. **Throttling & Backoff**: Respect per-user quota (max batch unit <= 50 requests), honor `Retry-After`, apply exponential backoff + random jitter on HTTP `429`, `500`, `503`, and handle HTTP `401` refresh once -> `NEEDS_REAUTH` without infinite loops.
  6. **Resilient Part Fetching**: Handle `404` on individual `messages.get` / `attachments.get` cleanly (message trashed/purged mid-sync) without failing the whole job.

---

## 2. Canonical Financial Data Aggregation Research (Plaid / FDX / OFX)

- **References**: Plaid Transactions Product & Categorization (`plaid.com/docs/transactions/transactions-data/`), Financial Data Exchange (FDX) FAQs, OFX 2.2 Specification.
- **Adopted Principles**:
  1. **Explicit Sign Convention**: Do not blindly invert signs like Plaid. Use canonical **positive magnitude `amount >= 0`** paired with explicit **`flowDirection` (`INFLOW` / `OUTFLOW` / `UNKNOWN`)** alongside separate signed analytical projection (`+amount` for inflow, `-amount` for outflow) and an explicit **`economicClass`** field (`INCOME`, `EXPENSE`, `CREDIT_CARD_PAYMENT`, `INTERNAL_TRANSFER`, `REFUND`, `REVERSAL`, `BANK_CHARGE`, `INTEREST_RECEIVED`, `INTEREST_PAID`, `INVESTMENT`, `LOAN_PRINCIPAL`, `LOAN_INTEREST`, `CASH_WITHDRAWAL`, `CASH_DEPOSIT`, `CASHBACK`, `TAX`, `UNKNOWN`).
  2. **Deduplication Identifiers**: Preserve OFX `FITID`, bank UTR/RRN (`referenceId`), UPI Tx ID (`upiTxId`), Gmail `messageId`, `threadId`, and `attachmentId` with deterministic hashing + source provenance table (`source_transaction_evidence`).

---

## 3. Security Standards Research (OWASP)

- **References**: OWASP API Security Top 10 (2023), OWASP Top 10, OWASP File Upload Cheat Sheet, OWASP Secrets Management Cheat Sheet, OWASP Session/Authorization Cheat Sheets.
- **Adopted Controls**:
  1. **API1 BOLA / Ownership**: Explicit object-level ownership guard (`personId` / owner scope) on mailbox connections, bank password vault records, staged statements, and accounts/transactions.
  2. **Secrets & Key Domain Separation**: Separate `APP_DOCUMENT_PASSWORD_KEY` from `APP_TOKEN_ENCRYPTION_KEY`; AES-256-GCM + fresh 12-byte IV per secret; explicit `key_version` + rotation endpoint; never return plaintext secrets in any response or log.
  3. **File Upload & Parser Hardening**: Magic-byte validation (`%PDF`, OOXML ZIP with `ZipSecureFile` ratio guard, XML XXE `DISALLOW_DOCTYPE_DECL`), sanitized filenames, bounded size/pages/rows, in-memory PDF decryption, failed-attempt lockout.
  4. **Headers & Injection Defenses**: Strict CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, conditional HSTS, CSV formula sanitization, and RAG untrusted evidence fencing.
