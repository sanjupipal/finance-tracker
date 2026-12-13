package com.financetracker.ai.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Performs FK-safe SQLite cleanup before deleting transactions, bills, or source documents
 * while PRAGMA foreign_keys=ON is active.
 */
@Service
public class EntityCleanupService {

    private final JdbcTemplate jdbc;

    public EntityCleanupService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public void deleteTransactionSafely(String txId) {
        jdbc.update(
                "UPDATE raw_messages SET transaction_id = NULL, processing_status = 'DELETED' "
                        + "WHERE transaction_id = ?", txId);
        jdbc.update(
                "DELETE FROM duplicate_candidates WHERE primary_tx_id = ? OR candidate_tx_id = ?",
                txId, txId);
        jdbc.update("UPDATE bills SET last_paid_tx_id = NULL WHERE last_paid_tx_id = ?", txId);
        jdbc.update(
                "UPDATE transactions SET linked_transaction_id = NULL WHERE linked_transaction_id = ?",
                txId);
        jdbc.update("DELETE FROM transaction_splits WHERE transaction_id = ?", txId);
        jdbc.update("DELETE FROM transaction_tags WHERE transaction_id = ?", txId);
        jdbc.update("UPDATE statement_import_rows SET persisted_tx_id = NULL WHERE persisted_tx_id = ?", txId);
        jdbc.update("DELETE FROM transactions WHERE id = ?", txId);
    }

    @Transactional
    public void deleteBillSafely(String billId) {
        jdbc.update("UPDATE transactions SET bill_id = NULL WHERE bill_id = ?", billId);
        jdbc.update("DELETE FROM bills WHERE id = ?", billId);
    }

    @Transactional
    public void clearSourceDocumentRefs(String docId) {
        jdbc.update("UPDATE transactions SET source_document_id = NULL WHERE source_document_id = ?", docId);
        jdbc.update("UPDATE bills SET source_document_id = NULL WHERE source_document_id = ?", docId);
        jdbc.update(
                "UPDATE duplicate_candidates SET source_document_id = NULL WHERE source_document_id = ?",
                docId);
    }
}
