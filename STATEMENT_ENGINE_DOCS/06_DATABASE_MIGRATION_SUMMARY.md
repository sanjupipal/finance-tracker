# 06. Database Migration Summary (`V18`)

## Migration Script
- **File**: [V18__statement_ingestion_engine.sql](file:///home/sanju/Desktop/Fnc-app/src/main/resources/db/migration/V18__statement_ingestion_engine.sql)
- **Applied cleanly** via Flyway during Spring Boot startup and verified against Hibernate `spring.jpa.hibernate.ddl-auto=validate`.

## Schema Additions & Indexes
1. **`accounts`**: added `last4 VARCHAR(4)` + index `idx_accounts_last4`.
2. **`import_batches`**: added `file_name`, `detected_format`, `detected_bank`, `parser_version`, `validation_status`.
3. **`transactions`**: added `value_date DATE`, `import_batch_id VARCHAR(36)` + index `idx_tx_import_batch`.
4. **New table `statement_imports`**: stores staged upload metadata (`file_name`, `file_size`, `file_sha256`, `detected_format`, `statement_category`, `detected_bank`, `account_hint`, `currency`, `period_start`, `period_end`, `page_count`, `status`, `validation_status`, `parser_version`, `target_account_id`, `target_person_id`, `source_document_id`, `import_batch_id`, statement balances/dues, `validation_json`, timestamps). Indexed on `file_sha256` and `status`.
5. **New table `statement_import_rows`**: stores raw & normalized candidate rows (`statement_import_id` FK `ON DELETE CASCADE`, extraction provenance `source_page`/`source_row`/`extraction_method`/`raw_line`, dates, merchant/description, `utr_number`/`upi_tx_id`/`cheque_number`/`reference_id`, `debit_amount`/`credit_amount`/`amount`/`running_balance`, `tx_type`/`subtype`/`payment_method`, `category_id` FK, `confidence`, `duplicate_class`, `row_status`, `included`, `tx_fingerprint`, `persisted_tx_id` FK).
6. **Delete Safety**: `EntityCleanupService.deleteTransactionSafely` clears `statement_import_rows.persisted_tx_id = NULL` before deleting a ledger transaction.
