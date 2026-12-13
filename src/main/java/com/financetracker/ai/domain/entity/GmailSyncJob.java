package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "gmail_sync_jobs")
public class GmailSyncJob {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "connection_id", length = 36, nullable = false)
    private String connectionId;

    @Column(name = "person_id", length = 36)
    private String personId;

    @Column(name = "gmail_email", length = 255)
    private String gmailEmail;

    @Column(name = "sync_type", length = 30, nullable = false)
    private String syncType;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt = LocalDateTime.now();

    @Column(name = "finished_at")
    private LocalDateTime finishedAt;

    @Column(name = "start_history_id", length = 100)
    private String startHistoryId;

    @Column(name = "end_history_id", length = 100)
    private String endHistoryId;

    @Column(name = "next_page_token", columnDefinition = "TEXT")
    private String nextPageToken;

    @Column(name = "pages_fetched", nullable = false)
    private int pagesFetched = 0;

    @Column(name = "messages_discovered", nullable = false)
    private int messagesDiscovered = 0;

    @Column(name = "messages_processed", nullable = false)
    private int messagesProcessed = 0;

    @Column(name = "financial_emails_detected", nullable = false)
    private int financialEmailsDetected = 0;

    @Column(name = "attachments_detected", nullable = false)
    private int attachmentsDetected = 0;

    @Column(name = "attachments_imported", nullable = false)
    private int attachmentsImported = 0;

    @Column(name = "transactions_created", nullable = false)
    private int transactionsCreated = 0;

    @Column(name = "transactions_updated", nullable = false)
    private int transactionsUpdated = 0;

    @Column(name = "skipped_count", nullable = false)
    private int skippedCount = 0;

    @Column(name = "duplicate_count", nullable = false)
    private int duplicateCount = 0;

    @Column(name = "failed_count", nullable = false)
    private int failedCount = 0;

    @Column(name = "error_summary", columnDefinition = "TEXT")
    private String errorSummary;

    protected GmailSyncJob() {}

    public GmailSyncJob(String id, String connectionId, String personId, String gmailEmail, String syncType) {
        this.id = id;
        this.connectionId = connectionId;
        this.personId = personId;
        this.gmailEmail = gmailEmail;
        this.syncType = syncType;
        this.status = "RUNNING";
        this.startedAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getConnectionId() { return connectionId; }
    public String getPersonId() { return personId; }
    public String getGmailEmail() { return gmailEmail; }
    public String getSyncType() { return syncType; }
    public void setSyncType(String syncType) { this.syncType = syncType; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public LocalDateTime getFinishedAt() { return finishedAt; }
    public void setFinishedAt(LocalDateTime finishedAt) { this.finishedAt = finishedAt; }
    public String getStartHistoryId() { return startHistoryId; }
    public void setStartHistoryId(String startHistoryId) { this.startHistoryId = startHistoryId; }
    public String getEndHistoryId() { return endHistoryId; }
    public void setEndHistoryId(String endHistoryId) { this.endHistoryId = endHistoryId; }
    public String getNextPageToken() { return nextPageToken; }
    public void setNextPageToken(String nextPageToken) { this.nextPageToken = nextPageToken; }
    public int getPagesFetched() { return pagesFetched; }
    public void setPagesFetched(int pagesFetched) { this.pagesFetched = pagesFetched; }
    public int getMessagesDiscovered() { return messagesDiscovered; }
    public void setMessagesDiscovered(int v) { this.messagesDiscovered = v; }
    public int getMessagesProcessed() { return messagesProcessed; }
    public void setMessagesProcessed(int v) { this.messagesProcessed = v; }
    public int getFinancialEmailsDetected() { return financialEmailsDetected; }
    public void setFinancialEmailsDetected(int v) { this.financialEmailsDetected = v; }
    public int getAttachmentsDetected() { return attachmentsDetected; }
    public void setAttachmentsDetected(int v) { this.attachmentsDetected = v; }
    public int getAttachmentsImported() { return attachmentsImported; }
    public void setAttachmentsImported(int v) { this.attachmentsImported = v; }
    public int getTransactionsCreated() { return transactionsCreated; }
    public void setTransactionsCreated(int v) { this.transactionsCreated = v; }
    public int getTransactionsUpdated() { return transactionsUpdated; }
    public void setTransactionsUpdated(int v) { this.transactionsUpdated = v; }
    public int getSkippedCount() { return skippedCount; }
    public void setSkippedCount(int skippedCount) { this.skippedCount = skippedCount; }
    public int getDuplicateCount() { return duplicateCount; }
    public void setDuplicateCount(int duplicateCount) { this.duplicateCount = duplicateCount; }
    public int getFailedCount() { return failedCount; }
    public void setFailedCount(int failedCount) { this.failedCount = failedCount; }
    public String getErrorSummary() { return errorSummary; }
    public void setErrorSummary(String errorSummary) { this.errorSummary = errorSummary; }
}
