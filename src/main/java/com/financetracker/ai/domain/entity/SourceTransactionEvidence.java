package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "source_transaction_evidence")
public class SourceTransactionEvidence {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "transaction_id", length = 36, nullable = false)
    private String transactionId;

    @Column(name = "source_type", length = 40, nullable = false)
    private String sourceType;

    @Column(name = "email_message_id", length = 36)
    private String emailMessageId;

    @Column(name = "email_attachment_id", length = 36)
    private String emailAttachmentId;

    @Column(name = "statement_import_id", length = 36)
    private String statementImportId;

    @Column(name = "source_document_id", length = 36)
    private String sourceDocumentId;

    @Column(name = "external_ref", length = 128)
    private String externalRef;

    @Column(name = "extracted_amount", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal extractedAmount;

    @Column(name = "flow_direction", length = 20)
    private String flowDirection;

    @Column(name = "economic_class", length = 40)
    private String economicClass;

    @Column(name = "evidence_snippet", columnDefinition = "TEXT")
    private String evidenceSnippet;

    @Column(name = "confidence", columnDefinition = "DECIMAL(5, 4)")
    private BigDecimal confidence;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected SourceTransactionEvidence() {}

    public SourceTransactionEvidence(String id, String transactionId, String sourceType) {
        this.id = id;
        this.transactionId = transactionId;
        this.sourceType = sourceType;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getTransactionId() { return transactionId; }
    public String getSourceType() { return sourceType; }
    public String getEmailMessageId() { return emailMessageId; }
    public void setEmailMessageId(String emailMessageId) { this.emailMessageId = emailMessageId; }
    public String getEmailAttachmentId() { return emailAttachmentId; }
    public void setEmailAttachmentId(String id) { this.emailAttachmentId = id; }
    public String getStatementImportId() { return statementImportId; }
    public void setStatementImportId(String id) { this.statementImportId = id; }
    public String getSourceDocumentId() { return sourceDocumentId; }
    public void setSourceDocumentId(String id) { this.sourceDocumentId = id; }
    public String getExternalRef() { return externalRef; }
    public void setExternalRef(String externalRef) { this.externalRef = externalRef; }
    public BigDecimal getExtractedAmount() { return extractedAmount; }
    public void setExtractedAmount(BigDecimal extractedAmount) { this.extractedAmount = extractedAmount; }
    public String getFlowDirection() { return flowDirection; }
    public void setFlowDirection(String flowDirection) { this.flowDirection = flowDirection; }
    public String getEconomicClass() { return economicClass; }
    public void setEconomicClass(String economicClass) { this.economicClass = economicClass; }
    public String getEvidenceSnippet() { return evidenceSnippet; }
    public void setEvidenceSnippet(String evidenceSnippet) { this.evidenceSnippet = evidenceSnippet; }
    public BigDecimal getConfidence() { return confidence; }
    public void setConfidence(BigDecimal confidence) { this.confidence = confidence; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
