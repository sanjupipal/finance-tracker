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
    embedding_blob BYTEA,
    metadata_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(document_id, chunk_index)
);

CREATE INDEX idx_doc_chunks_doc_id ON document_chunks(document_id);
CREATE INDEX idx_doc_chunks_date ON document_chunks(doc_date);

ALTER TABLE document_chunks ADD COLUMN IF NOT EXISTS search_vector tsvector;
CREATE INDEX IF NOT EXISTS idx_document_chunks_search_vector
    ON document_chunks USING GIN(search_vector);

CREATE OR REPLACE FUNCTION document_chunks_search_vector_refresh() RETURNS trigger AS $$
BEGIN
    NEW.search_vector := to_tsvector('simple', COALESCE(NEW.chunk_text, ''));
    RETURN NEW;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_document_chunks_search_vector ON document_chunks;
CREATE TRIGGER trg_document_chunks_search_vector
BEFORE INSERT OR UPDATE OF chunk_text ON document_chunks
FOR EACH ROW EXECUTE FUNCTION document_chunks_search_vector_refresh();

UPDATE document_chunks
SET search_vector = to_tsvector('simple', COALESCE(chunk_text, ''));
