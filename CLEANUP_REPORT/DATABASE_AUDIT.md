# Database & Migration Audit — Phase 1

**Engine:** SQLite + HikariCP (`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;`)  
**Schema Management:** Flyway (`V1`–`V16`) + Hibernate (`ddl-auto: validate`)  
**Direct Evidence:** Verified against migrations `V1`–`V16`, all 22 entities, SQL queries, and `finance-tracker-ai.db` / `:memory:?cache=shared` inspection.

---

## 1. Critical Finding: SQLite Timestamp Type Mismatch (`INTEGER` Epoch Millis vs `TEXT`)

- **Root Cause:** JPA entities declare `LocalDateTime` / `LocalDate` fields without an active `@Converter(autoApply = true)` (`ai/tools/SQLiteLocalDateTimeConverter.java` is unused and outputs `Long`). Consequently, `sqlite-jdbc:3.45.1.0` stores Hibernate-persisted timestamps as **13-digit `INTEGER` epoch milliseconds** (`transactions.tx_date = 1797057000000`, `investments.investment_date = 1789237800000`). Meanwhile, Flyway seed/defaults and `JdbcTemplate` queries write & compare **`'YYYY-MM-DD HH:MM:SS'` `TEXT`** (`PeriodRange.sqlStart()`, `FinanceEngine.java:100`, `TransactionRepository.java:98-103`, `AccountService.java:97`, `InsightsService.java:109`, `RagQueryHandlers.java:114`, `RagExtraHandlers.java:59`).
- **Measured Failure:** In SQLite type ordering, `INTEGER < TEXT` is always true (`1797057000000 >= '2026-01-01 00:00:00'` evaluates to **false**). Any transaction inserted via `JpaTransactionRepository` (`TransactionService.create`, `TransactionIngestionWriter`, `CreditCardService.recordPayment`) is silently invisible to date-bounded analytics, Safe-to-Spend, Insights, RAG period totals, and `±48h` duplicate detection!
- **Additional Storage Note:** `Budget.java` lacks `@PrePersist`/`@PreUpdate`, leaving `budgets.updated_at` stale on updates.

---

## 2. Table Classification Matrix (`V1`–`V16`)

| Table | Classification | Key Issues Found | Recommended Action |
|---|---|---|---|
| `persons` | **KEEP** | Mixed text/epoch `created_at` in legacy rows | Normalize timestamps safely in future migration |
| `accounts` | **KEEP / OPTIMIZE** | Missing `idx_accounts_person(person_id)`; write-only `balance_updated_at` (`V12:10`) | Add `idx_accounts_person(person_id)` |
| `categories` | **KEEP / OPTIMIZE** | Unused `parent_id` column (`V1:26`, never seeded/read) | Keep non-destructively (**DEPRECATE** `parent_id`) |
| `transactions` | **OPTIMIZE (P0)** | `INTEGER` vs `TEXT` `tx_date`; missing `raw_message_id` FK; missing indexes on `(account_id, status, tx_date)`, `(status, tx_date)`, `(account_id, amount, tx_date)`, `(source_document_id)`, `(raw_message_id)`; unused `posting_date` (`V12:24`) | Normalize `tx_date` via canonical JPA converter + `V17` migration; add 5 composite/lookup indexes |
| `raw_messages` | **OPTIMIZE (P1)** | Exact duplicate index `idx_raw_msg_hash` (`V1:111`) duplicating `UNIQUE(message_hash)` (`V1:53`); missing `(transaction_id)` & `(processing_status)` indexes; unused `received_at` | Drop `idx_raw_msg_hash`; add `idx_raw_msg_tx_id` & `idx_raw_msg_status` |
| `merchant_rules` | **KEEP** | `match_type` always `'CONTAINS'`; matching hardcoded in Java | Keep schema; wire or document `match_type` |
| `goals` | **KEEP** | Clean; active CRUD | Retain as-is |
| `investments` | **KEEP / OPTIMIZE** | Unused `account_id` (`V1:87` — never written by DTO/service); missing `(person_id)` & `(investment_date)` indexes | Add `idx_investments_person` & `idx_investments_date` |
| `import_batches` | **OPTIMIZE** | Missing `(status, completed_at)` & `(started_at)` indexes; unused V14 fields (`connection_id`, `cursor_before`, `cursor_after`, `error_message`) & zeroed `rules_created` | Add indexes `idx_import_batches_status_comp` & `idx_import_batches_started` |
| `chat_conversations` | **KEEP** | `V7` removed `created_at`/`updated_at` & index; active conversation root | Optionally restore `updated_at_ms` later |
| `chat_messages` | **KEEP** | `V16` restored `created_at_ms`, `seq_no`, `metadata_json`, `idx_chat_msg_conv_seq` | Retain as-is |
| `budgets` | **KEEP / OPTIMIZE** | `Budget.java` lacks `@PreUpdate` for `updated_at` | Add `@PrePersist`/`@PreUpdate` in `Budget.java` |
| `mailbox_connections` | **OPTIMIZE** | Unused `label`, `sync_checkpoint`, `history_id`, `token_key_version`; index can include `created_at` | Add `idx_mailbox_provider_created` & drop `idx_mailbox_provider` |
| `financial_source_documents` | **OPTIMIZE (P1)** | `idx_source_doc_msg` (`V10:29`) subsumed by `uq_source_doc_provider_msg`; missing `(connection_id)` & `(created_at)` indexes; `extracted_text` write-only duplicate of chunks | Drop `idx_source_doc_msg`; add `idx_source_doc_conn` & `idx_source_doc_created` |
| `credit_cards` | **OPTIMIZE** | `DECIMAL(12,2)` vs `DECIMAL(15,2)` elsewhere; overloaded `holder_name` string instead of `person_id`; missing `(account_id)` index | Add `idx_credit_cards_account(account_id)` |
| `bills` | **OPTIMIZE** | Missing indexes on `source_document_id` & `last_paid_tx_id` | Add `idx_bills_source_doc` & `idx_bills_last_paid_tx` |
| `transaction_splits` | **OPTIMIZE** | Missing `(transaction_id, category_id)` & `(transaction_id, created_at)` | Add `idx_splits_tx_cat` |
| `tags` | **KEEP** | Active unique slug lookup | Retain as-is |
| `transaction_tags` | **KEEP** | Composite PK `(transaction_id, tag_id)` + `idx_tx_tags_tag_id` | Retain as-is |
| `duplicate_candidates` | **OPTIMIZE (P1)** | Missing `(status, created_at)`, `(primary_tx_id)`, `(candidate_tx_id)`, `(source_document_id)` indexes | Add all 4 missing indexes in `V17` |
| `document_chunks` & `document_chunks_fts` | **OPTIMIZE (P1)** | `idx_doc_chunks_doc_id` duplicates leading prefix of `UNIQUE(document_id, chunk_index)`; missing `(created_at)`; `embedding_*`/`token_count`/`account_id`/`metadata_json` unused | Drop `idx_doc_chunks_doc_id`; add `idx_doc_chunks_created`; keep `embedding_*` marked **DEPRECATE** / future vector reservation |
| `ingestion_cursors` | **DEPRECATE / REMOVE CANDIDATE** | Zero references across `src/main` & `src/test` (`V14:47-52`) | Remove unused JPA entity/repo cleanly; stage/confirm before dropping table |

---

## 3. Foreign Keys & Export/Import Integrity

1. **Missing `ON DELETE SET NULL` FKs** on `V1`/`V12`/`V13`/`V15` (`raw_messages.transaction_id`, `transactions.linked_transaction_id`, `transactions.source_document_id`, `transactions.bill_id`, `bills.source_document_id`, `bills.last_paid_tx_id`, `document_chunks.account_id`) force manual FK clearing in `EntityCleanupService` under `PRAGMA foreign_keys=ON`.
2. **`ExportService` completeness gap:** `exportAllMap()` omits `transaction_splits`, `tags`, `transaction_tags`, `credit_cards`, `duplicate_candidates`, `raw_messages`, and `financial_source_documents`; `importAll()` only restores V1 transaction columns (dropping splits, tags, V12/V13 columns, and other 8 tables).
