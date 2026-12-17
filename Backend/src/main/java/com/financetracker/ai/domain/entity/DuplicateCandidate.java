package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "duplicate_candidates")
public class DuplicateCandidate {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "primary_tx_id", length = 36)
    private String primaryTxId;

    @Column(name = "candidate_tx_id", length = 36)
    private String candidateTxId;

    @Column(name = "raw_message_id", length = 36)
    private String rawMessageId;

    @Column(name = "source_document_id", length = 36)
    private String sourceDocumentId;

    @Column(name = "match_score", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal matchScore;

    @Column(name = "match_reason", length = 120, nullable = false)
    private String matchReason;

    @Column(name = "status", length = 20, nullable = false)
    private String status = "PENDING";

    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected DuplicateCandidate() {}

    public DuplicateCandidate(String id, String primaryTxId, String candidateTxId,
                              String rawMessageId, String sourceDocumentId,
                              BigDecimal matchScore, String matchReason) {
        this.id = id;
        this.primaryTxId = primaryTxId;
        this.candidateTxId = candidateTxId;
        this.rawMessageId = rawMessageId;
        this.sourceDocumentId = sourceDocumentId;
        this.matchScore = matchScore;
        this.matchReason = matchReason;
        this.status = "PENDING";
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getPrimaryTxId() { return primaryTxId; }
    public String getCandidateTxId() { return candidateTxId; }
    public String getRawMessageId() { return rawMessageId; }
    public String getSourceDocumentId() { return sourceDocumentId; }
    public BigDecimal getMatchScore() { return matchScore; }
    public String getMatchReason() { return matchReason; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDateTime getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(LocalDateTime resolvedAt) { this.resolvedAt = resolvedAt; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
