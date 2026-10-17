package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "import_batches")
public class ImportBatch {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "source", length = 50, nullable = false)
    private String source;

    @Column(name = "total_messages", nullable = false)
    private int totalMessages;

    @Column(name = "processed_messages", nullable = false)
    private int processedMessages;

    @Column(name = "successful_messages", nullable = false)
    private int successfulMessages;

    @Column(name = "review_messages", nullable = false)
    private int reviewMessages;

    @Column(name = "ignored_messages", nullable = false)
    private int ignoredMessages;

    @Column(name = "duplicate_messages", nullable = false)
    private int duplicateMessages;

    @Column(name = "failed_messages", nullable = false)
    private int failedMessages;

    @Column(name = "accounts_created", nullable = false)
    private int accountsCreated;

    @Column(name = "rules_created", nullable = false)
    private int rulesCreated;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "started_at", nullable = false, updatable = false)
    private LocalDateTime startedAt = LocalDateTime.now();

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    protected ImportBatch() {}

    public ImportBatch(String id, String source, int totalMessages, String status) {
        this.id = id;
        this.source = source;
        this.totalMessages = totalMessages;
        this.status = status;
    }

    public String getId() { return id; }
    public String getSource() { return source; }
    public int getTotalMessages() { return totalMessages; }
    public int getSuccessfulMessages() { return successfulMessages; }
    public int getReviewMessages() { return reviewMessages; }
    public int getIgnoredMessages() { return ignoredMessages; }
    public int getDuplicateMessages() { return duplicateMessages; }
    public int getFailedMessages() { return failedMessages; }
    public int getAccountsCreated() { return accountsCreated; }
    public int getRulesCreated() { return rulesCreated; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public void setProcessedMessages(int v) { this.processedMessages = v; }
    public int getProcessedMessages() { return processedMessages; }
    public void setAccountsCreated(int v) { this.accountsCreated = v; }
    public void setRulesCreated(int v) { this.rulesCreated = v; }
    public void setCompletedAt(LocalDateTime v) { this.completedAt = v; }
}
