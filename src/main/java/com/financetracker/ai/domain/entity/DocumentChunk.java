package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "document_chunks")
public class DocumentChunk {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "document_id", length = 36, nullable = false)
    private String documentId;

    @Column(name = "chunk_index", nullable = false)
    private int chunkIndex;

    @Column(name = "chunk_text", columnDefinition = "TEXT", nullable = false)
    private String chunkText;

    @Column(name = "token_count", nullable = false)
    private int tokenCount;

    @Column(name = "doc_date")
    private LocalDateTime docDate;

    @Column(name = "account_id", length = 36)
    private String accountId;

    @Column(name = "embedding_model", length = 100)
    private String embeddingModel;

    @Column(name = "embedding_dim")
    private Integer embeddingDim;

    @Lob
    @Column(name = "embedding_blob", columnDefinition = "BLOB")
    private byte[] embeddingBlob;

    @Column(name = "metadata_json", columnDefinition = "TEXT")
    private String metadataJson;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected DocumentChunk() {}

    public DocumentChunk(String id, String documentId, int chunkIndex, String chunkText,
                         int tokenCount, LocalDateTime docDate, String accountId, String metadataJson) {
        this.id = id;
        this.documentId = documentId;
        this.chunkIndex = chunkIndex;
        this.chunkText = chunkText;
        this.tokenCount = tokenCount;
        this.docDate = docDate;
        this.accountId = accountId;
        this.metadataJson = metadataJson;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getDocumentId() { return documentId; }
    public int getChunkIndex() { return chunkIndex; }
    public String getChunkText() { return chunkText; }
    public int getTokenCount() { return tokenCount; }
    public LocalDateTime getDocDate() { return docDate; }
    public String getAccountId() { return accountId; }
    public String getEmbeddingModel() { return embeddingModel; }
    public void setEmbeddingModel(String embeddingModel) { this.embeddingModel = embeddingModel; }
    public Integer getEmbeddingDim() { return embeddingDim; }
    public void setEmbeddingDim(Integer embeddingDim) { this.embeddingDim = embeddingDim; }
    public byte[] getEmbeddingBlob() { return embeddingBlob; }
    public void setEmbeddingBlob(byte[] embeddingBlob) { this.embeddingBlob = embeddingBlob; }
    public String getMetadataJson() { return metadataJson; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
