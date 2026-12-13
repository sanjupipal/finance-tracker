# Migration & Backup Report

**Date:** 2026-12-12  

---

## 1. Pre-Cleanup Backup Verification

- **Source File:** `/home/sanju/Desktop/Fnc-app/finance-tracker-ai.db` (`628 KB`)
- **Backup Created:** `/home/sanju/Desktop/Fnc-app/.backups/finance-tracker-ai.db.pre-cleanup.bak`
- **SHA-256 Checksum:** `7f480ab717657f32f67b16fbe40741910649ff2e0d67c9ef7006253672e9331c`
- **Recovery Procedure:**
  1. Stop backend service / container (`docker compose stop backend`).
  2. Restore backup: `cp -p .backups/finance-tracker-ai.db.pre-cleanup.bak finance-tracker-ai.db`.
  3. Restart backend (`docker compose up -d`).

---

## 2. Flyway Migration Summary

Applied additive migration without editing `V1`–`V16`:
- **[V17__cleanup_indexes_and_normalize_timestamps.sql](file:///home/sanju/Desktop/Fnc-app/src/main/resources/db/migration/V17__cleanup_indexes_and_normalize_timestamps.sql):**
  1. Safely converts any 13-digit epoch-millis (`INTEGER`/`REAL`) or `'T'`-delimited timestamps in SQLite to canonical `'YYYY-MM-DD HH:MM:SS'` (`TIMESTAMP`) and `'YYYY-MM-DD'` (`DATE`) text (`chat_messages.created_at_ms` intentionally preserved as `BIGINT`).
  2. Drops 4 duplicate/subsumed indexes (`idx_raw_msg_hash`, `idx_doc_chunks_doc_id`, `idx_source_doc_msg`, `idx_mailbox_provider`).
  3. Creates 22 missing lookup & composite indexes across `transactions`, `transaction_splits`, `raw_messages`, `duplicate_candidates`, `bills`, `credit_cards`, `financial_source_documents`, `document_chunks`, `import_batches`, `accounts`, `investments`, and `mailbox_connections`.

---

## 3. Staged Non-Destructive Future Drop Candidates

Per safety policy, no physical tables or historical financial columns were dropped blindly in `V17`. After confirming zero external dependencies across production backups, a future `V18` migration may optionally clean up:
- `ingestion_cursors` table (`0` references in app or tests)
- `transactions.posting_date`, `categories.parent_id`, `raw_messages.received_at`, `import_batches.{connection_id,cursor_before,cursor_after,error_message}`
