# Database Cleanup Report

**Date:** 2026-12-12  
**Migration Added:** [V17__cleanup_indexes_and_normalize_timestamps.sql](file:///home/sanju/Desktop/Fnc-app/src/main/resources/db/migration/V17__cleanup_indexes_and_normalize_timestamps.sql)  
**HIBERNATE Dialect Integration:** [SQLiteTemporalTypeContributor.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/config/SQLiteTemporalTypeContributor.java)  

---

## 1. Critical Storage Defect Fixed (Timestamp Type Mismatch)

- **Issue:** Without an active SQLite text temporal binder, `sqlite-jdbc:3.45.1.0` persisted Hibernate `LocalDateTime` and `LocalDate` attributes as 13-digit `INTEGER` epoch milliseconds, whereas Flyway SQL, `PeriodRange.sqlStart()`, `FinanceEngine`, `TransactionRepository`, `AccountService`, `InsightsService`, `RagQueryHandlers`, and `RagExtraHandlers` compare timestamps as `'yyyy-MM-dd HH:mm:ss'` `TEXT`. In SQLite type affinity ordering, `INTEGER < TEXT` is always true, hiding JPA-saved rows from date-bounded queries.
- **Fix:**
  1. Added [SQLiteTextTimestampJdbcType.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/config/SQLiteTextTimestampJdbcType.java) (`Types.TIMESTAMP`) and [SQLiteTextDateJdbcType.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/config/SQLiteTextDateJdbcType.java) (`Types.DATE`), registered via `META-INF/services/org.hibernate.boot.model.TypeContributor` (`SQLiteTemporalTypeContributor`). This preserves Hibernate `ddl-auto: validate` while binding canonical `'yyyy-MM-dd HH:mm:ss'` / `'yyyy-MM-dd'` strings on write and safely decoding both canonical text and legacy integer epoch millis on read.
  2. Added Flyway `V17` normalization `UPDATE`s (`WHERE typeof(col) IN ('integer', 'real')`) across all temporal `TIMESTAMP` and `DATE` columns (leaving `chat_messages.created_at_ms BIGINT` intact).
  3. Added `@PrePersist`/`@PreUpdate` lifecycle hooks to [Budget.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/domain/entity/Budget.java) so `budgets.updated_at` refreshes on edits.

---

## 2. Objects Classified, Optimized, Deprecated, & Removed

| Object | Action | Classification | Rationale & Recovery |
|---|---|---|---|
| `idx_raw_msg_hash`, `idx_doc_chunks_doc_id`, `idx_source_doc_msg`, `idx_mailbox_provider` | **Removed in V17** | `REMOVE` | Redundant with `UNIQUE(message_hash)`, leading prefix of `UNIQUE(document_id, chunk_index)`, `uq_source_doc_provider_msg`, and superseded by `idx_mailbox_provider_created`. Non-destructive; re-creatable with `CREATE INDEX`. |
| 22 composite & FK lookup indexes (`idx_tx_account_status_date`, `idx_tx_status_date`, `idx_tx_account_amount_date`, `idx_tx_source_doc`, `idx_tx_raw_msg`, `idx_splits_tx_cat`, `idx_raw_msg_tx_id`, `idx_raw_msg_status`, `idx_dup_status_created`, `idx_dup_primary_tx`, `idx_dup_candidate_tx`, `idx_dup_source_doc`, `idx_bills_source_doc`, `idx_bills_last_paid_tx`, `idx_credit_cards_account`, `idx_source_doc_conn`, `idx_source_doc_created`, `idx_doc_chunks_created`, `idx_import_batches_status_comp`, `idx_import_batches_started`, `idx_accounts_person`, `idx_investments_person`, `idx_investments_date`, `idx_mailbox_provider_created`) | **Created in V17** | `OPTIMIZE` | Eliminate full-table scans on Ledger split filters, duplicate queue/merge, FK cleanup (`EntityCleanupService`), `MailboxService` connection purge, `AccountService`, and `ImportService` sync stats. |
| `ingestion_cursors` table | **Retained in SQLite / JPA entity removed** | `DEPRECATE` | Zero runtime or test callers (`V14:47-52`). Unused Java ORM (`IngestionCursor`, `IngestionCursorRepository`) removed; physical SQLite table staged non-destructively in case future sync cursors use it. |
| `categories.parent_id`, `transactions.posting_date`, `raw_messages.received_at`, `investments.account_id`, `import_batches.{connection_id,cursor_before,cursor_after,error_message}`, `mailbox_connections.{label,sync_checkpoint,history_id,token_key_version}`, `financial_source_documents.extracted_text`, `document_chunks.{embedding_model,embedding_dim,embedding_blob,account_id,token_count,metadata_json}` | **Retained** | `DEPRECATE` | Kept in SQLite schema to avoid destructive table rebuilds; documented in `DATABASE_AUDIT.md`. |
| `ExportService` JSON backup/restore | **Enhanced** | `OPTIMIZE` | `exportAllMap()` now includes `transaction_splits`, `tags`, `transaction_tags`, and `credit_cards` (still omitting `mailbox_connections` OAuth secrets) and `importAll()` preserves `payment_method`, `reference_id`, `tx_hash`, `subtype`, `is_split`. |
