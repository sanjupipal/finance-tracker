package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "email_messages")
public class EmailMessage {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "connection_id", length = 36, nullable = false)
    private String connectionId;

    @Column(name = "sync_job_id", length = 36)
    private String syncJobId;

    @Column(name = "gmail_message_id", length = 128, nullable = false)
    private String gmailMessageId;

    @Column(name = "gmail_thread_id", length = 128)
    private String gmailThreadId;

    @Column(name = "history_id", length = 100)
    private String historyId;

    @Column(name = "sender_address", length = 255)
    private String senderAddress;

    @Column(name = "sender_domain", length = 150)
    private String senderDomain;

    @Column(name = "subject", length = 500)
    private String subject;

    @Column(name = "received_at")
    private LocalDateTime receivedAt;

    @Column(name = "notification_type", length = 50)
    private String notificationType;

    @Column(name = "flow_direction", length = 20)
    private String flowDirection;

    @Column(name = "economic_class", length = 40)
    private String economicClass;

    @Column(name = "confidence_tier", length = 20)
    private String confidenceTier;

    @Column(name = "confidence_score", columnDefinition = "DECIMAL(5, 4)")
    private BigDecimal confidenceScore;

    @Column(name = "processing_status", length = 30, nullable = false)
    private String processingStatus;

    @Column(name = "extracted_amount", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal extractedAmount;

    @Column(name = "currency", length = 10)
    private String currency;

    @Column(name = "evidence_json", columnDefinition = "TEXT")
    private String evidenceJson;

    @Column(name = "linked_transaction_id", length = 36)
    private String linkedTransactionId;

    @Column(name = "error_code", length = 80)
    private String errorCode;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "retry_count", nullable = false)
    private int retryCount = 0;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    protected EmailMessage() {}

    public EmailMessage(String id, String connectionId, String gmailMessageId, String processingStatus) {
        this.id = id;
        this.connectionId = connectionId;
        this.gmailMessageId = gmailMessageId;
        this.processingStatus = processingStatus;
        this.createdAt = LocalDateTime.now();
        this.updatedAt = this.createdAt;
    }

    public String getId() { return id; }
    public String getConnectionId() { return connectionId; }
    public String getSyncJobId() { return syncJobId; }
    public void setSyncJobId(String syncJobId) { this.syncJobId = syncJobId; }
    public String getGmailMessageId() { return gmailMessageId; }
    public String getGmailThreadId() { return gmailThreadId; }
    public void setGmailThreadId(String gmailThreadId) { this.gmailThreadId = gmailThreadId; }
    public String getHistoryId() { return historyId; }
    public void setHistoryId(String historyId) { this.historyId = historyId; }
    public String getSenderAddress() { return senderAddress; }
    public void setSenderAddress(String senderAddress) { this.senderAddress = senderAddress; }
    public String getSenderDomain() { return senderDomain; }
    public void setSenderDomain(String senderDomain) { this.senderDomain = senderDomain; }
    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }
    public LocalDateTime getReceivedAt() { return receivedAt; }
    public void setReceivedAt(LocalDateTime receivedAt) { this.receivedAt = receivedAt; }
    public String getNotificationType() { return notificationType; }
    public void setNotificationType(String notificationType) { this.notificationType = notificationType; }
    public String getFlowDirection() { return flowDirection; }
    public void setFlowDirection(String flowDirection) { this.flowDirection = flowDirection; }
    public String getEconomicClass() { return economicClass; }
    public void setEconomicClass(String economicClass) { this.economicClass = economicClass; }
    public String getConfidenceTier() { return confidenceTier; }
    public void setConfidenceTier(String confidenceTier) { this.confidenceTier = confidenceTier; }
    public BigDecimal getConfidenceScore() { return confidenceScore; }
    public void setConfidenceScore(BigDecimal confidenceScore) { this.confidenceScore = confidenceScore; }
    public String getProcessingStatus() { return processingStatus; }
    public void setProcessingStatus(String s) { this.processingStatus = s; this.updatedAt = LocalDateTime.now(); }
    public BigDecimal getExtractedAmount() { return extractedAmount; }
    public void setExtractedAmount(BigDecimal extractedAmount) { this.extractedAmount = extractedAmount; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getEvidenceJson() { return evidenceJson; }
    public void setEvidenceJson(String evidenceJson) { this.evidenceJson = evidenceJson; }
    public String getLinkedTransactionId() { return linkedTransactionId; }
    public void setLinkedTransactionId(String id) { this.linkedTransactionId = id; }
    public String getErrorCode() { return errorCode; }
    public void setErrorCode(String errorCode) { this.errorCode = errorCode; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public int getRetryCount() { return retryCount; }
    public void setRetryCount(int retryCount) { this.retryCount = retryCount; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
