CREATE TABLE document_chunks (
    id VARCHAR(36) PRIMARY KEY,
    document_id VARCHAR(36) NOT NULL REFERENCES financial_source_documents(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    chunk_text TEXT NOT NULL,
    token_count INT NOT NULL DEFAULT 0,
    doc_date TIMESTAMP,
    account_id VARCHAR(36) REFERENCES accounts(id),
    embedding_model VARCHAR(100),
    embedding_dim INT,
    embedding_blob BLOB,
    metadata_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(document_id, chunk_index)
);

CREATE INDEX idx_doc_chunks_doc_id ON document_chunks(document_id);
CREATE INDEX idx_doc_chunks_date ON document_chunks(doc_date);

-- FTS5 virtual table kept outside JPA entities so ddl-auto=validate passes cleanly
CREATE VIRTUAL TABLE document_chunks_fts USING fts5(
    chunk_id UNINDEXED,
    document_id UNINDEXED,
    chunk_text,
    content='document_chunks',
    content_rowid='rowid',
    tokenize='porter unicode61'
);

CREATE TRIGGER trg_doc_chunks_ai AFTER INSERT ON document_chunks BEGIN
    INSERT INTO document_chunks_fts(rowid, chunk_id, document_id, chunk_text)
    VALUES (new.rowid, new.id, new.document_id, new.chunk_text);
END;

CREATE TRIGGER trg_doc_chunks_ad AFTER DELETE ON document_chunks BEGIN
    INSERT INTO document_chunks_fts(document_chunks_fts, rowid, chunk_id, document_id, chunk_text)
    VALUES ('delete', old.rowid, old.id, old.document_id, old.chunk_text);
END;

CREATE TRIGGER trg_doc_chunks_au AFTER UPDATE OF chunk_text ON document_chunks BEGIN
    INSERT INTO document_chunks_fts(document_chunks_fts, rowid, chunk_id, document_id, chunk_text)
    VALUES ('delete', old.rowid, old.id, old.document_id, old.chunk_text);
    INSERT INTO document_chunks_fts(rowid, chunk_id, document_id, chunk_text)
    VALUES (new.rowid, new.id, new.document_id, new.chunk_text);
END;
