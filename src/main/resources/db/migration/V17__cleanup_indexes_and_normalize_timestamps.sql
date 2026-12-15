-- PostgreSQL-native performance and lookup indexes.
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
