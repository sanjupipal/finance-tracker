-- V18: Production Financial Statement Ingestion Engine schema (staging, reconciliation,
-- line-level traceability, account last4 matching, and batch linkage).

ALTER TABLE accounts ADD COLUMN last4 VARCHAR(4);
CREATE INDEX IF NOT EXISTS idx_accounts_last4 ON accounts(last4);

ALTER TABLE import_batches ADD COLUMN file_name VARCHAR(255);
ALTER TABLE import_batches ADD COLUMN detected_format VARCHAR(40);
ALTER TABLE import_batches ADD COLUMN detected_bank VARCHAR(120);
ALTER TABLE import_batches ADD COLUMN parser_version VARCHAR(40);
ALTER TABLE import_batches ADD COLUMN validation_status VARCHAR(40);

ALTER TABLE transactions ADD COLUMN value_date DATE;
ALTER TABLE transactions ADD COLUMN import_batch_id VARCHAR(36) REFERENCES import_batches(id);
CREATE INDEX IF NOT EXISTS idx_tx_import_batch ON transactions(import_batch_id);

CREATE TABLE statement_imports (
    id VARCHAR(36) PRIMARY KEY,
    file_name VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL DEFAULT 0,
    file_sha256 VARCHAR(64) NOT NULL,
    detected_format VARCHAR(40) NOT NULL,
    statement_category VARCHAR(30) NOT NULL DEFAULT 'BANK',
    detected_bank VARCHAR(120),
    account_hint VARCHAR(32),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    period_start DATE,
    period_end DATE,
    page_count INT NOT NULL DEFAULT 1,
    status VARCHAR(30) NOT NULL DEFAULT 'PREVIEW_READY',
    validation_status VARCHAR(30) NOT NULL DEFAULT 'NEEDS_REVIEW',
    parser_version VARCHAR(40),
    target_account_id VARCHAR(36) REFERENCES accounts(id),
    target_person_id VARCHAR(36) REFERENCES persons(id),
    source_document_id VARCHAR(36) REFERENCES financial_source_documents(id),
    import_batch_id VARCHAR(36) REFERENCES import_batches(id),
    opening_balance DECIMAL(15, 2),
    closing_balance DECIMAL(15, 2),
    total_debits DECIMAL(15, 2),
    total_credits DECIMAL(15, 2),
    total_due DECIMAL(15, 2),
    min_due DECIMAL(15, 2),
    due_date DATE,
    validation_json TEXT,
    error_message TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_stmt_imp_sha256 ON statement_imports(file_sha256);
CREATE INDEX IF NOT EXISTS idx_stmt_imp_status ON statement_imports(status);
CREATE INDEX IF NOT EXISTS idx_stmt_imp_created ON statement_imports(created_at);

CREATE TABLE statement_import_rows (
    id VARCHAR(36) PRIMARY KEY,
    statement_import_id VARCHAR(36) NOT NULL REFERENCES statement_imports(id) ON DELETE CASCADE,
    row_index INT NOT NULL,
    source_page INT,
    source_row INT,
    extraction_method VARCHAR(40),
    raw_line TEXT,
    tx_date VARCHAR(32),
    value_date DATE,
    posting_date DATE,
    description TEXT,
    merchant VARCHAR(150),
    reference_id VARCHAR(100),
    utr_number VARCHAR(64),
    upi_tx_id VARCHAR(80),
    cheque_number VARCHAR(40),
    debit_amount DECIMAL(15, 2),
    credit_amount DECIMAL(15, 2),
    amount DECIMAL(15, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    direction VARCHAR(20) NOT NULL,
    running_balance DECIMAL(15, 2),
    tx_type VARCHAR(30) NOT NULL DEFAULT 'EXPENSE',
    subtype VARCHAR(50),
    payment_method VARCHAR(50),
    category_id VARCHAR(50) REFERENCES categories(id),
    card_last4 VARCHAR(4),
    confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.9000,
    duplicate_class VARCHAR(30) NOT NULL DEFAULT 'NEW',
    duplicate_match_tx_id VARCHAR(36),
    row_status VARCHAR(30) NOT NULL DEFAULT 'READY',
    validation_notes TEXT,
    included BOOLEAN NOT NULL DEFAULT TRUE,
    tx_fingerprint VARCHAR(64),
    persisted_tx_id VARCHAR(36) REFERENCES transactions(id)
);

CREATE INDEX IF NOT EXISTS idx_stmt_rows_imp ON statement_import_rows(statement_import_id, row_index);
CREATE INDEX IF NOT EXISTS idx_stmt_rows_fp ON statement_import_rows(tx_fingerprint);
CREATE INDEX IF NOT EXISTS idx_stmt_rows_tx ON statement_import_rows(persisted_tx_id);
