# Database Inventory: Cloud SQL `finance-pg` / `finance_tracker`

Status: read-only audit, 2026-12-19. No database objects, permissions, or data were modified.

## Method

- Connected through the Cloud SQL Auth Proxy (instance `finance-pg`, asia-south1).
- Credentials read from Secret Manager into the process environment; never printed or written to disk.
- Connected as the application user `finance_app`, with `default_transaction_read_only = on` and `BEGIN READ ONLY`.
- Inspected database `finance_tracker` only.

## Engine and size

| Item | Value | Notes |
|---|---|---|
| Server version | **PostgreSQL 15.20** | Project docs say PostgreSQL 16. Docs are wrong; see "Discrepancies" |
| Database size (`pg_database_size`) | **11 MB** (11,066,727 bytes) | Earlier Cloud Monitoring figure of 0.111 GB was whole-disk usage, not database size |
| Extensions | `plpgsql` 1.0 only | No `pgcrypto`, `pg_trgm`, or other extensions |

## Object counts (schema `public`)

| Object | Count |
|---|---:|
| Base tables | 40 |
| Views | 0 |
| Indexes | 135 |
| Constraints (table_constraints) | 456 |
| Sequences (`pg_class` relkind S) | 0 |
| Functions | 1 (`document_chunks_search_vector_refresh`) |
| Triggers | 2 (both on `document_chunks`, calling the function above) |

Sequences: the database contains no sequence objects. Primary-key generation (identity vs. other) was not inspected, so the sequence-reset question is open until the inventory checks column defaults.

## Flyway history

`flyway_schema_history`: **28 rows, all `success = true`**, versions 1 through 28, the last being `28 default theme light` (installed 2026-12-18). V27 (`remove unused seed data`) and V28 (`default theme light`) both succeeded.

The migration plan says "Flyway V26". The actual latest version is **V28**. Any migration target must use V28.

## Row counts (exact, all 40 tables)

Non-zero tables:

| Table | Rows |
|---|---:|
| `statement_import_rows` | 143 |
| `categories` | 13 |
| `notification_preferences` | 18 |
| `flyway_schema_history` | 28 |
| `chat_messages` | 16 |
| `bills` | 4 |
| `merchant_rules` | 4 |
| `user_security_events` | 7 |
| `chat_conversations` | 2 |
| `login_attempts` | 2 |
| `persons` | 2 |
| `user_preferences` | 2 |
| `users` | 2 |
| `accounts` | 1 |
| `household_preferences` | 1 |
| `statement_imports` | 1 |

All other 24 tables are empty, including **`transactions` (0 rows)**, `budgets`, `goals`, `investments`, `credit_cards`, `raw_messages`, `email_messages`, `mailbox_connections`, `spring_session`, and `transaction_splits`.

**Resolved (2026-12-19):** `transactions` is legitimately empty. The only statement import (`hdfcbank.pdf`) failed validation and was never confirmed, so nothing was written to `transactions`. See "Scope decision" below.

## Scope decision: failed `hdfcbank.pdf` import (owner decision, 2026-12-19)

**Root cause of the empty ledger:** the one statement import never passed validation, so its rows were never committed.

| Item | Production state (read-only check) |
|---|---|
| Import record `statement_imports` | 1 row, `hdfcbank.pdf`, status `PREVIEW_READY`, validation `FAILED`, 69,405 bytes, SHA-256 `5459ce50…755076` |
| Staging rows `statement_import_rows` | 143: 136 `INVALID`, 7 `NEEDS_REVIEW`. `persisted_tx_id` set on 0. `included` = true on all 143 |
| Validation failures | 68 rows missing transaction date; running balance breaks on 74 of 74 transitions |
| Original PDF bytes in the database | **Not present**. `financial_source_documents` = 0 rows; `statement_imports` has no source-document reference |
| Original PDF on this machine | Found at `~/.local/share/Trash/files/hdfcbank.pdf`. **SHA-256 matches the production record** |
| Audit history | `security_audit_events` = 0; `user_security_events` = 7 (login/security events, not import events) |

**Owner decision:** `hdfcbank.pdf` is no longer required.

Consequences for the migration:
1. The import and its 143 staging rows are **excluded** from the trusted financial-data baseline.
2. They must **not** be migrated into any production ledger.
3. Nobody may approve or commit this import.
4. The `transactions` table stays empty. This is not a migration defect. No transactions may be fabricated to fill it.
5. **Not deleted:** the production import rows, the Trash copy of the PDF, and the audit rows all stay. Deleting any of them needs separate explicit deletion approval.
6. The Trash copy is at risk if the Trash is emptied. Keep it or move it to a location you choose before any cleanup.

## Gmail integration status

**Not yet configured.** `mailbox_connections`, `email_messages`, `raw_messages`, `gmail_sync_jobs`, and `import_batches` are all empty. No `@Scheduled` job exists, so nothing ingests automatically. Per owner instruction, Gmail sync was not enabled and no new Gmail integration was added as part of this migration.

## Largest objects (total size incl. indexes)

| Table | Total | Indexes |
|---|---:|---:|
| `statement_import_rows` | 216 kB | 104 kB |
| `transactions` | 168 kB | 160 kB |
| `spring_session` | 104 kB | 64 kB |
| `bills` | 96 kB | 80 kB |

Every table is under 250 kB. The largest index footprint is on `transactions`.

## Connection and role information

- Database users: `finance_app` (application) and `postgres` (superuser). Not inspected further.
- Application pool (Hikari): max 10, min idle 2, per instance.

## Backups (Cloud SQL, existing)

- Automated daily backups, all `SUCCESSFUL` in the last 5 days.
- Latest automated backup: 2026-12-18 22:13 UTC. On-demand backup: 2026-12-18 19:18 UTC.
- Backup size was not returned by the API (`dataSizeBytes` absent).
- Point-in-time recovery enabled.

## Discrepancies with project documentation

| Item | Documented | Actual |
|---|---|---|
| PostgreSQL version | 16 (`CLAUDE.md`, plan) | **15.20** |
| Latest Flyway migration | V26 (plan) | **V28** |
| Database size | 500 MB–1 GB (plan) | **11 MB** |

## Verification

- A full `pg_dump -Fc` (read-only) restored into a local PostgreSQL 15 container: all 40 table row counts match production, 28 Flyway rows, 135 indexes, 2 triggers. See `BACKUP-AND-RECOVERY-PLAN.md`.
- One restore error: `unrecognized configuration parameter "transaction_timeout"`. It comes from the dump's PostgreSQL 18 client headers, which set a parameter that only exists in PostgreSQL 17+. It was ignored and changed no data.
