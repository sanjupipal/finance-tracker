package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.util.Optional;

@Entity
@Table(name = "raw_messages")
public class RawMessage {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "source", length = 50, nullable = false)
    private String source;

    @Column(name = "message_hash", length = 64, nullable = false, unique = true)
    private String messageHash;

    @Column(name = "message_text", columnDefinition = "TEXT", nullable = false)
    private String messageText;

    @Column(name = "received_at")
    private LocalDateTime receivedAt;

    @Column(name = "processing_status", length = 30, nullable = false)
    private String processingStatus;

    @Column(name = "classification", length = 50)
    private String classification;

    @Column(name = "transaction_id", length = 36)
    private String transactionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "transaction_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Transaction transaction;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    protected RawMessage() {}

    public RawMessage(String id, String source, String messageHash, String messageText,
            String processingStatus) {
        this.id = id;
        this.source = source;
        this.messageHash = messageHash;
        this.messageText = messageText;
        this.processingStatus = processingStatus;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getSource() { return source; }
    public String getMessageHash() { return messageHash; }
    public String getMessageText() { return messageText; }
    public String getProcessingStatus() { return processingStatus; }
    public void setProcessingStatus(String s) { this.processingStatus = s; }
    public String getClassification() { return classification; }
    public void setClassification(String c) { this.classification = c; }
    public String getTransactionId() { return transactionId; }
    public void setTransactionId(String t) { this.transactionId = t; }
    public Optional<Transaction> getTransaction() { return Optional.ofNullable(transaction); }
}
