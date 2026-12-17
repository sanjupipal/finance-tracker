package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "financial_source_documents")
public class FinancialSourceDocument {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "connection_id", length = 36)
    private String connectionId;

    @Column(name = "source_provider", length = 50, nullable = false)
    private String sourceProvider;

    @Column(name = "provider_message_id", length = 255, nullable = false)
    private String providerMessageId;

    @Column(name = "document_type", length = 50, nullable = false)
    private String documentType;

    @Column(name = "statement_period", length = 100)
    private String statementPeriod;

    @Column(name = "processing_status", length = 30, nullable = false)
    private String processingStatus;

    @Column(name = "extraction_metadata", columnDefinition = "TEXT")
    private String extractionMetadata;

    @Column(name = "content_hash", length = 64)
    private String contentHash;

    @Column(name = "extracted_text", columnDefinition = "TEXT")
    private String extractedText;

    @Column(name = "doc_date")
    private LocalDateTime docDate;

    @Column(name = "error_code", length = 100)
    private String errorCode;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected FinancialSourceDocument() {}

    public FinancialSourceDocument(String id, String sourceProvider, String providerMessageId,
                                   String documentType, String statementPeriod, String processingStatus,
                                   String extractionMetadata, String errorCode) {
        this.id = id;
        this.sourceProvider = sourceProvider;
        this.providerMessageId = providerMessageId;
        this.documentType = documentType;
        this.statementPeriod = statementPeriod;
        this.processingStatus = processingStatus;
        this.extractionMetadata = extractionMetadata;
        this.errorCode = errorCode;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getConnectionId() { return connectionId; }
    public String getSourceProvider() { return sourceProvider; }
    public String getProviderMessageId() { return providerMessageId; }
    public String getDocumentType() { return documentType; }
    public String getStatementPeriod() { return statementPeriod; }
    public String getProcessingStatus() { return processingStatus; }
    public String getExtractionMetadata() { return extractionMetadata; }
    public String getContentHash() { return contentHash; }
    public String getExtractedText() { return extractedText; }
    public LocalDateTime getDocDate() { return docDate; }
    public String getErrorCode() { return errorCode; }
    public LocalDateTime getCreatedAt() { return createdAt; }

    public void setConnectionId(String connectionId) { this.connectionId = connectionId; }
    public void setProcessingStatus(String processingStatus) { this.processingStatus = processingStatus; }
    public void setExtractionMetadata(String extractionMetadata) { this.extractionMetadata = extractionMetadata; }
    public void setContentHash(String contentHash) { this.contentHash = contentHash; }
    public void setExtractedText(String extractedText) { this.extractedText = extractedText; }
    public void setDocDate(LocalDateTime docDate) { this.docDate = docDate; }
    public void setErrorCode(String errorCode) { this.errorCode = errorCode; }
}
