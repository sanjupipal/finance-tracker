-- Phase 2 DB Cleanup: Timestamp type normalization (SQLite integer epoch-ms -> canonical text),
-- redundant index removal, and missing composite/FK lookup indexes.

-- 1. Normalize any epoch-millis or ISO 'T' timestamps to canonical 'YYYY-MM-DD HH:MM:SS'
UPDATE transactions SET tx_date = datetime(tx_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(tx_date) IN ('integer', 'real');
UPDATE transactions SET tx_date = REPLACE(SUBSTR(tx_date, 1, 19), 'T', ' ') WHERE typeof(tx_date) = 'text' AND tx_date LIKE '%T%';
UPDATE transactions SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE transactions SET updated_at = datetime(updated_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(updated_at) IN ('integer', 'real');
UPDATE transactions SET posting_date = datetime(posting_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(posting_date) IN ('integer', 'real');

UPDATE persons SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE persons SET updated_at = datetime(updated_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(updated_at) IN ('integer', 'real');

UPDATE accounts SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE accounts SET updated_at = datetime(updated_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(updated_at) IN ('integer', 'real');
UPDATE accounts SET balance_updated_at = datetime(balance_updated_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(balance_updated_at) IN ('integer', 'real');

UPDATE raw_messages SET received_at = datetime(received_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(received_at) IN ('integer', 'real');
UPDATE raw_messages SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');

UPDATE import_batches SET started_at = datetime(started_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(started_at) IN ('integer', 'real');
UPDATE import_batches SET completed_at = datetime(completed_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(completed_at) IN ('integer', 'real');

UPDATE budgets SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE budgets SET updated_at = datetime(updated_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(updated_at) IN ('integer', 'real');

UPDATE mailbox_connections SET last_sync_time = datetime(last_sync_time / 1000.0, 'unixepoch', 'localtime') WHERE typeof(last_sync_time) IN ('integer', 'real');
UPDATE mailbox_connections SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE mailbox_connections SET updated_at = datetime(updated_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(updated_at) IN ('integer', 'real');

UPDATE financial_source_documents SET doc_date = datetime(doc_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(doc_date) IN ('integer', 'real');
UPDATE financial_source_documents SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');

UPDATE credit_cards SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');

UPDATE bills SET next_due_date = date(next_due_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(next_due_date) IN ('integer', 'real');
UPDATE bills SET last_paid_date = date(last_paid_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(last_paid_date) IN ('integer', 'real');
UPDATE bills SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE bills SET updated_at = datetime(updated_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(updated_at) IN ('integer', 'real');

UPDATE transaction_splits SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE tags SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE duplicate_candidates SET resolved_at = datetime(resolved_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(resolved_at) IN ('integer', 'real');
UPDATE duplicate_candidates SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');
UPDATE document_chunks SET doc_date = datetime(doc_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(doc_date) IN ('integer', 'real');
UPDATE document_chunks SET created_at = datetime(created_at / 1000.0, 'unixepoch', 'localtime') WHERE typeof(created_at) IN ('integer', 'real');

UPDATE goals SET target_date = date(target_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(target_date) IN ('integer', 'real');
UPDATE investments SET investment_date = date(investment_date / 1000.0, 'unixepoch', 'localtime') WHERE typeof(investment_date) IN ('integer', 'real');
UPDATE investments SET investment_date = SUBSTR(investment_date, 1, 10) WHERE typeof(investment_date) = 'text' AND LENGTH(investment_date) > 10;

-- 2. Remove redundant / duplicate indexes
DROP INDEX IF EXISTS idx_raw_msg_hash;
DROP INDEX IF EXISTS idx_doc_chunks_doc_id;
DROP INDEX IF EXISTS idx_source_doc_msg;
DROP INDEX IF EXISTS idx_mailbox_provider;

-- 3. Add missing performance & FK lookup indexes
CREATE INDEX IF NOT EXISTS idx_tx_account_status_date ON transactions(account_id, status, tx_date);
CREATE INDEX IF NOT EXISTS idx_tx_status_date ON transactions(status, tx_date);
CREATE INDEX IF NOT EXISTS idx_tx_account_amount_date ON transactions(account_id, amount, tx_date);
CREATE INDEX IF NOT EXISTS idx_tx_source_doc ON transactions(source_document_id);
CREATE INDEX IF NOT EXISTS idx_tx_raw_msg ON transactions(raw_message_id);

CREATE INDEX IF NOT EXISTS idx_splits_tx_cat ON transaction_splits(transaction_id, category_id);
CREATE INDEX IF NOT EXISTS idx_raw_msg_tx_id ON raw_messages(transaction_id);
CREATE INDEX IF NOT EXISTS idx_raw_msg_status ON raw_messages(processing_status);

CREATE INDEX IF NOT EXISTS idx_dup_status_created ON duplicate_candidates(status, created_at);
CREATE INDEX IF NOT EXISTS idx_dup_primary_tx ON duplicate_candidates(primary_tx_id);
CREATE INDEX IF NOT EXISTS idx_dup_candidate_tx ON duplicate_candidates(candidate_tx_id);
CREATE INDEX IF NOT EXISTS idx_dup_source_doc ON duplicate_candidates(source_document_id);

CREATE INDEX IF NOT EXISTS idx_bills_source_doc ON bills(source_document_id);
CREATE INDEX IF NOT EXISTS idx_bills_last_paid_tx ON bills(last_paid_tx_id);
CREATE INDEX IF NOT EXISTS idx_credit_cards_account ON credit_cards(account_id);

CREATE INDEX IF NOT EXISTS idx_source_doc_conn ON financial_source_documents(connection_id);
CREATE INDEX IF NOT EXISTS idx_source_doc_created ON financial_source_documents(created_at);
CREATE INDEX IF NOT EXISTS idx_doc_chunks_created ON document_chunks(created_at);

CREATE INDEX IF NOT EXISTS idx_import_batches_status_comp ON import_batches(status, completed_at);
CREATE INDEX IF NOT EXISTS idx_import_batches_started ON import_batches(started_at);

CREATE INDEX IF NOT EXISTS idx_accounts_person ON accounts(person_id);
CREATE INDEX IF NOT EXISTS idx_investments_person ON investments(person_id);
CREATE INDEX IF NOT EXISTS idx_investments_date ON investments(investment_date);
CREATE INDEX IF NOT EXISTS idx_mailbox_provider_created ON mailbox_connections(provider, created_at);
