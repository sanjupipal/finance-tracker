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

    @Column(name = "connection_id", length = 36)
    private String connectionId;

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

    @Column(name = "cursor_before", length = 255)
    private String cursorBefore;

    @Column(name = "cursor_after", length = 255)
    private String cursorAfter;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "file_name", length = 255)
    private String fileName;

    @Column(name = "detected_format", length = 40)
    private String detectedFormat;

    @Column(name = "detected_bank", length = 120)
    private String detectedBank;

    @Column(name = "parser_version", length = 40)
    private String parserVersion;

    @Column(name = "validation_status", length = 40)
    private String validationStatus;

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
    public String getConnectionId() { return connectionId; }
    public void setConnectionId(String connectionId) { this.connectionId = connectionId; }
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
    public String getCursorBefore() { return cursorBefore; }
    public void setCursorBefore(String cursorBefore) { this.cursorBefore = cursorBefore; }
    public String getCursorAfter() { return cursorAfter; }
    public void setCursorAfter(String cursorAfter) { this.cursorAfter = cursorAfter; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public void setProcessedMessages(int v) { this.processedMessages = v; }
    public int getProcessedMessages() { return processedMessages; }
    public void setSuccessfulMessages(int v) { this.successfulMessages = v; }
    public void setReviewMessages(int v) { this.reviewMessages = v; }
    public void setIgnoredMessages(int v) { this.ignoredMessages = v; }
    public void setDuplicateMessages(int v) { this.duplicateMessages = v; }
    public void setFailedMessages(int v) { this.failedMessages = v; }
    public void setAccountsCreated(int v) { this.accountsCreated = v; }
    public void setRulesCreated(int v) { this.rulesCreated = v; }
    public void setCompletedAt(LocalDateTime v) { this.completedAt = v; }
    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }
    public String getDetectedFormat() { return detectedFormat; }
    public void setDetectedFormat(String detectedFormat) { this.detectedFormat = detectedFormat; }
    public String getDetectedBank() { return detectedBank; }
    public void setDetectedBank(String detectedBank) { this.detectedBank = detectedBank; }
    public String getParserVersion() { return parserVersion; }
    public void setParserVersion(String parserVersion) { this.parserVersion = parserVersion; }
    public String getValidationStatus() { return validationStatus; }
    public void setValidationStatus(String validationStatus) { this.validationStatus = validationStatus; }
}
