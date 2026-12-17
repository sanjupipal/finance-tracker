CREATE TABLE transaction_splits (
    id VARCHAR(36) PRIMARY KEY,
    transaction_id VARCHAR(36) NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    category_id VARCHAR(50) REFERENCES categories(id),
    amount DECIMAL(15, 2) NOT NULL,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_splits_tx_id ON transaction_splits(transaction_id);

CREATE TABLE tags (
    id VARCHAR(36) PRIMARY KEY,
    slug VARCHAR(64) NOT NULL UNIQUE,
    display_name VARCHAR(80) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE transaction_tags (
    transaction_id VARCHAR(36) NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    tag_id VARCHAR(36) NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (transaction_id, tag_id)
);

CREATE INDEX idx_tx_tags_tag_id ON transaction_tags(tag_id);

CREATE TABLE duplicate_candidates (
    id VARCHAR(36) PRIMARY KEY,
    primary_tx_id VARCHAR(36) REFERENCES transactions(id) ON DELETE CASCADE,
    candidate_tx_id VARCHAR(36) REFERENCES transactions(id) ON DELETE CASCADE,
    raw_message_id VARCHAR(36) REFERENCES raw_messages(id) ON DELETE SET NULL,
    source_document_id VARCHAR(36) REFERENCES financial_source_documents(id) ON DELETE SET NULL,
    match_score DECIMAL(5, 4) NOT NULL,
    match_reason VARCHAR(120) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    resolved_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dup_status ON duplicate_candidates(status);

ALTER TABLE import_batches ADD COLUMN connection_id VARCHAR(36);
ALTER TABLE import_batches ADD COLUMN cursor_before VARCHAR(255);
ALTER TABLE import_batches ADD COLUMN cursor_after VARCHAR(255);
ALTER TABLE import_batches ADD COLUMN error_message TEXT;

CREATE TABLE ingestion_cursors (
    source_key VARCHAR(120) PRIMARY KEY,
    cursor_value VARCHAR(255) NOT NULL,
    last_batch_id VARCHAR(36) REFERENCES import_batches(id),
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Multi-turn conversation filter state for grounded Hybrid RAG inheritance
ALTER TABLE chat_conversations ADD COLUMN active_filters_json TEXT;
