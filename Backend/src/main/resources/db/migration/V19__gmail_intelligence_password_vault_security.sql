-- V19: Gmail sync completeness, Financial Email Intelligence canonical axes,
-- encrypted Bank PDF Password Vault, cross-source provenance, and security audit trail.

-- 1. Canonical financial axes and email provenance on transactions
ALTER TABLE transactions ADD COLUMN debit_amount DECIMAL(15, 2);
ALTER TABLE transactions ADD COLUMN credit_amount DECIMAL(15, 2);
ALTER TABLE transactions ADD COLUMN flow_direction VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE transactions ADD COLUMN economic_class VARCHAR(40) NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE transactions ADD COLUMN gmail_message_id VARCHAR(128);
ALTER TABLE transactions ADD COLUMN gmail_thread_id VARCHAR(128);
ALTER TABLE transactions ADD COLUMN attachment_id VARCHAR(128);
ALTER TABLE transactions ADD COLUMN original_extraction_value VARCHAR(255);
ALTER TABLE transactions ADD COLUMN parser_version VARCHAR(40);
ALTER TABLE transactions ADD COLUMN classification_version VARCHAR(40);
ALTER TABLE transactions ADD COLUMN source_evidence_json TEXT;

CREATE INDEX IF NOT EXISTS idx_tx_gmail_msg ON transactions(gmail_message_id);
CREATE INDEX IF NOT EXISTS idx_tx_flow_econ ON transactions(flow_direction, economic_class);

-- Safe non-destructive backfill for historical rows
UPDATE transactions
SET flow_direction = CASE
        WHEN UPPER(type) IN ('INCOME', 'REFUND') OR UPPER(type) LIKE '%CREDIT%' THEN 'INFLOW'
        WHEN UPPER(type) IN ('EXPENSE', 'INVESTMENT', 'TRANSFER', 'CC_PAYMENT', 'LOAN_REPAYMENT', 'CASH_WITHDRAWAL') THEN 'OUTFLOW'
        ELSE 'UNKNOWN'
    END,
    economic_class = CASE
        WHEN UPPER(type) = 'INCOME' THEN 'INCOME'
        WHEN UPPER(type) = 'REFUND' THEN 'REFUND'
        WHEN UPPER(type) = 'INVESTMENT' THEN 'INVESTMENT'
        WHEN UPPER(type) = 'CC_PAYMENT' OR UPPER(subtype) LIKE '%CC_PAYMENT%' OR UPPER(subtype) LIKE '%CREDIT_CARD_PAYMENT%' THEN 'CREDIT_CARD_PAYMENT'
        WHEN UPPER(type) = 'TRANSFER' THEN 'INTERNAL_TRANSFER'
        WHEN UPPER(type) = 'CASH_WITHDRAWAL' THEN 'CASH_WITHDRAWAL'
        WHEN UPPER(type) = 'LOAN_REPAYMENT' THEN 'LOAN_PRINCIPAL'
        WHEN UPPER(type) = 'EXPENSE' THEN 'EXPENSE'
        ELSE 'UNKNOWN'
    END
WHERE flow_direction = 'UNKNOWN';

-- 2. Mailbox connection incremental sync state
ALTER TABLE mailbox_connections ADD COLUMN sync_paused BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE mailbox_connections ADD COLUMN last_checkpoint_at TIMESTAMP;
ALTER TABLE mailbox_connections ADD COLUMN total_synced_messages BIGINT NOT NULL DEFAULT 0;

-- 3. Durable Gmail sync job history & checkpoints
CREATE TABLE gmail_sync_jobs (
    id VARCHAR(36) PRIMARY KEY,
    connection_id VARCHAR(36) NOT NULL REFERENCES mailbox_connections(id) ON DELETE CASCADE,
    person_id VARCHAR(36),
    gmail_email VARCHAR(255),
    sync_type VARCHAR(30) NOT NULL,
    status VARCHAR(30) NOT NULL,
    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMP,
    start_history_id VARCHAR(100),
    end_history_id VARCHAR(100),
    next_page_token TEXT,
    pages_fetched INT NOT NULL DEFAULT 0,
    messages_discovered INT NOT NULL DEFAULT 0,
    messages_processed INT NOT NULL DEFAULT 0,
    financial_emails_detected INT NOT NULL DEFAULT 0,
    attachments_detected INT NOT NULL DEFAULT 0,
    attachments_imported INT NOT NULL DEFAULT 0,
    transactions_created INT NOT NULL DEFAULT 0,
    transactions_updated INT NOT NULL DEFAULT 0,
    skipped_count INT NOT NULL DEFAULT 0,
    duplicate_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    error_summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_gmail_jobs_conn ON gmail_sync_jobs(connection_id, started_at);

-- 4. Tracked Gmail emails with classification evidence & failure retries
CREATE TABLE email_messages (
    id VARCHAR(36) PRIMARY KEY,
    connection_id VARCHAR(36) NOT NULL REFERENCES mailbox_connections(id) ON DELETE CASCADE,
    sync_job_id VARCHAR(36) REFERENCES gmail_sync_jobs(id) ON DELETE SET NULL,
    gmail_message_id VARCHAR(128) NOT NULL,
    gmail_thread_id VARCHAR(128),
    history_id VARCHAR(100),
    sender_address VARCHAR(255),
    sender_domain VARCHAR(150),
    subject VARCHAR(500),
    received_at TIMESTAMP,
    notification_type VARCHAR(50),
    flow_direction VARCHAR(20),
    economic_class VARCHAR(40),
    confidence_tier VARCHAR(20),
    confidence_score DECIMAL(5, 4),
    processing_status VARCHAR(30) NOT NULL,
    extracted_amount DECIMAL(15, 2),
    currency VARCHAR(10),
    evidence_json TEXT,
    linked_transaction_id VARCHAR(36) REFERENCES transactions(id) ON DELETE SET NULL,
    error_code VARCHAR(80),
    error_message TEXT,
    retry_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_email_conn_msg ON email_messages(connection_id, gmail_message_id);
CREATE INDEX IF NOT EXISTS idx_email_status ON email_messages(processing_status);

-- 5. Downloaded Gmail statement attachments & decryption/ingestion states
CREATE TABLE email_attachments (
    id VARCHAR(36) PRIMARY KEY,
    email_message_id VARCHAR(36) NOT NULL REFERENCES email_messages(id) ON DELETE CASCADE,
    connection_id VARCHAR(36) NOT NULL REFERENCES mailbox_connections(id) ON DELETE CASCADE,
    gmail_message_id VARCHAR(128) NOT NULL,
    gmail_attachment_id VARCHAR(255),
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(120),
    size_bytes BIGINT NOT NULL DEFAULT 0,
    sha256_hash VARCHAR(64),
    detected_format VARCHAR(40),
    detected_bank VARCHAR(120),
    statement_kind VARCHAR(30),
    status VARCHAR(40) NOT NULL,
    statement_import_id VARCHAR(36) REFERENCES statement_imports(id) ON DELETE SET NULL,
    password_config_id VARCHAR(36),
    failed_attempts INT NOT NULL DEFAULT 0,
    error_code VARCHAR(80),
    error_message TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_email_att_msg ON email_attachments(email_message_id);
CREATE INDEX IF NOT EXISTS idx_email_att_sha ON email_attachments(sha256_hash);
CREATE INDEX IF NOT EXISTS idx_email_att_status ON email_attachments(status);

-- 6. Encrypted Bank & Credit Card PDF Password Vault (encrypted strictly via APP_DOCUMENT_PASSWORD_KEY)
CREATE TABLE bank_pdf_password_configs (
    id VARCHAR(36) PRIMARY KEY,
    person_id VARCHAR(36) REFERENCES persons(id) ON DELETE SET NULL,
    bank_key VARCHAR(80) NOT NULL,
    bank_display_name VARCHAR(120) NOT NULL,
    statement_kind VARCHAR(30) NOT NULL DEFAULT 'BANK',
    account_last4 VARCHAR(8),
    password_mode VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
    template_code VARCHAR(60),
    encrypted_secret TEXT NOT NULL,
    key_version INT NOT NULL DEFAULT 1,
    masked_hint VARCHAR(32) NOT NULL DEFAULT '••••',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    failed_attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    locked_until TIMESTAMP,
    last_used_at TIMESTAMP,
    last_status VARCHAR(40),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pdf_pwd_bank ON bank_pdf_password_configs(bank_key, statement_kind);

-- 7. Cross-source transaction convergence provenance links
CREATE TABLE source_transaction_evidence (
    id VARCHAR(36) PRIMARY KEY,
    transaction_id VARCHAR(36) NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    source_type VARCHAR(40) NOT NULL,
    email_message_id VARCHAR(36),
    email_attachment_id VARCHAR(36),
    statement_import_id VARCHAR(36),
    source_document_id VARCHAR(36),
    external_ref VARCHAR(128),
    extracted_amount DECIMAL(15, 2),
    flow_direction VARCHAR(20),
    economic_class VARCHAR(40),
    evidence_snippet TEXT,
    confidence DECIMAL(5, 4),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_src_ev_tx ON source_transaction_evidence(transaction_id);
CREATE INDEX IF NOT EXISTS idx_src_ev_ref ON source_transaction_evidence(external_ref);

-- 8. Security & vault audit log (never stores secrets)
CREATE TABLE security_audit_events (
    id VARCHAR(36) PRIMARY KEY,
    event_type VARCHAR(60) NOT NULL,
    actor_scope VARCHAR(80),
    resource_type VARCHAR(60),
    resource_id VARCHAR(80),
    outcome VARCHAR(30) NOT NULL,
    details VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sec_audit_time ON security_audit_events(created_at);
