-- Normalize any remaining ISO 'T' timestamps in transactions to canonical 'YYYY-MM-DD HH:MM:SS'
UPDATE transactions
SET tx_date = REPLACE(SUBSTR(tx_date, 1, 19), 'T', ' ')
WHERE tx_date LIKE '%T%';

-- Accounts: balances, credit limits, and Safe-to-Spend inclusion
ALTER TABLE accounts ADD COLUMN current_balance DECIMAL(15, 2);
ALTER TABLE accounts ADD COLUMN credit_limit DECIMAL(15, 2);
ALTER TABLE accounts ADD COLUMN include_in_safe_to_spend BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE accounts ADD COLUMN balance_updated_at TIMESTAMP;

-- Credit cards: link to accounts and statement dues
ALTER TABLE credit_cards ADD COLUMN account_id VARCHAR(36) REFERENCES accounts(id);
ALTER TABLE credit_cards ADD COLUMN statement_balance DECIMAL(12, 2) DEFAULT 0.00;
ALTER TABLE credit_cards ADD COLUMN min_due DECIMAL(12, 2) DEFAULT 0.00;
ALTER TABLE credit_cards ADD COLUMN due_day INT;

-- Transactions: idempotency, refund linking, document provenance, splits, subtype
ALTER TABLE transactions ADD COLUMN tx_hash VARCHAR(64);
ALTER TABLE transactions ADD COLUMN linked_transaction_id VARCHAR(36) REFERENCES transactions(id);
ALTER TABLE transactions ADD COLUMN source_document_id VARCHAR(36) REFERENCES financial_source_documents(id);
ALTER TABLE transactions ADD COLUMN is_split BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE transactions ADD COLUMN subtype VARCHAR(50);
ALTER TABLE transactions ADD COLUMN posting_date TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tx_tx_hash
    ON transactions(tx_hash) WHERE tx_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_tx_account_ref
    ON transactions(account_id, reference_id) WHERE account_id IS NOT NULL AND reference_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_linked_id ON transactions(linked_transaction_id);
CREATE INDEX IF NOT EXISTS idx_tx_type_status_date ON transactions(type, status, tx_date);

-- Multi-account Gmail / mailbox metadata & key rotation versioning
ALTER TABLE mailbox_connections ADD COLUMN person_id VARCHAR(36) REFERENCES persons(id);
ALTER TABLE mailbox_connections ADD COLUMN label VARCHAR(100);
ALTER TABLE mailbox_connections ADD COLUMN token_key_version INT NOT NULL DEFAULT 1;
ALTER TABLE mailbox_connections ADD COLUMN history_id VARCHAR(100);
ALTER TABLE mailbox_connections ADD COLUMN last_error_code VARCHAR(100);
ALTER TABLE mailbox_connections ADD COLUMN last_error_message TEXT;
ALTER TABLE mailbox_connections ADD COLUMN updated_at TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mailbox_provider_account
    ON mailbox_connections(provider, provider_account_id) WHERE provider_account_id IS NOT NULL;

-- Financial source documents: connection linkage, content hash, extracted text, document date
ALTER TABLE financial_source_documents ADD COLUMN connection_id VARCHAR(36) REFERENCES mailbox_connections(id);
ALTER TABLE financial_source_documents ADD COLUMN content_hash VARCHAR(64);
ALTER TABLE financial_source_documents ADD COLUMN extracted_text TEXT;
ALTER TABLE financial_source_documents ADD COLUMN doc_date TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS uq_source_doc_provider_msg
    ON financial_source_documents(source_provider, provider_message_id);
CREATE INDEX IF NOT EXISTS idx_source_doc_content_hash
    ON financial_source_documents(content_hash);
