DROP TABLE IF EXISTS financial_source_documents;
DROP TABLE IF EXISTS mailbox_connections;

CREATE TABLE mailbox_connections (
    id VARCHAR(36) PRIMARY KEY,
    provider VARCHAR(50) NOT NULL,
    provider_account_id VARCHAR(255),
    access_token TEXT,
    refresh_token TEXT,
    scopes TEXT,
    status VARCHAR(30) NOT NULL,
    last_sync_time TIMESTAMP,
    sync_checkpoint VARCHAR(255),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE financial_source_documents (
    id VARCHAR(36) PRIMARY KEY,
    source_provider VARCHAR(50) NOT NULL,
    provider_message_id VARCHAR(255) NOT NULL,
    document_type VARCHAR(50) NOT NULL,
    statement_period VARCHAR(100),
    processing_status VARCHAR(30) NOT NULL,
    extraction_metadata TEXT,
    error_code VARCHAR(100),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_source_doc_msg ON financial_source_documents(provider_message_id);
CREATE INDEX idx_mailbox_provider ON mailbox_connections(provider);
