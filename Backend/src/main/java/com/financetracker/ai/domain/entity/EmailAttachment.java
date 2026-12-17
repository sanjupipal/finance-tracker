package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "email_attachments")
public class EmailAttachment {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "email_message_id", length = 36, nullable = false)
    private String emailMessageId;

    @Column(name = "connection_id", length = 36, nullable = false)
    private String connectionId;

    @Column(name = "gmail_message_id", length = 128, nullable = false)
    private String gmailMessageId;

    @Column(name = "gmail_attachment_id", length = 255)
    private String gmailAttachmentId;

    @Column(name = "file_name", length = 255, nullable = false)
    private String fileName;

    @Column(name = "mime_type", length = 120)
    private String mimeType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes = 0L;

    @Column(name = "sha256_hash", length = 64)
    private String sha256Hash;

    @Column(name = "detected_format", length = 40)
    private String detectedFormat;

    @Column(name = "detected_bank", length = 120)
    private String detectedBank;

    @Column(name = "statement_kind", length = 30)
    private String statementKind;

    @Column(name = "status", length = 40, nullable = false)
    private String status;

    @Column(name = "statement_import_id", length = 36)
    private String statementImportId;

    @Column(name = "password_config_id", length = 36)
    private String passwordConfigId;

    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts = 0;

    @Column(name = "error_code", length = 80)
    private String errorCode;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    protected EmailAttachment() {}

    public EmailAttachment(String id, String emailMessageId, String connectionId,
                           String gmailMessageId, String gmailAttachmentId, String fileName, String status) {
        this.id = id;
        this.emailMessageId = emailMessageId;
        this.connectionId = connectionId;
        this.gmailMessageId = gmailMessageId;
        this.gmailAttachmentId = gmailAttachmentId;
        this.fileName = fileName;
        this.status = status;
        this.createdAt = LocalDateTime.now();
        this.updatedAt = this.createdAt;
    }

    public String getId() { return id; }
    public String getEmailMessageId() { return emailMessageId; }
    public String getConnectionId() { return connectionId; }
    public String getGmailMessageId() { return gmailMessageId; }
    public String getGmailAttachmentId() { return gmailAttachmentId; }
    public void setGmailAttachmentId(String id) { this.gmailAttachmentId = id; }
    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }
    public String getMimeType() { return mimeType; }
    public void setMimeType(String mimeType) { this.mimeType = mimeType; }
    public long getSizeBytes() { return sizeBytes; }
    public void setSizeBytes(long sizeBytes) { this.sizeBytes = sizeBytes; }
    public String getSha256Hash() { return sha256Hash; }
    public void setSha256Hash(String sha256Hash) { this.sha256Hash = sha256Hash; }
    public String getDetectedFormat() { return detectedFormat; }
    public void setDetectedFormat(String detectedFormat) { this.detectedFormat = detectedFormat; }
    public String getDetectedBank() { return detectedBank; }
    public void setDetectedBank(String detectedBank) { this.detectedBank = detectedBank; }
    public String getStatementKind() { return statementKind; }
    public void setStatementKind(String statementKind) { this.statementKind = statementKind; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; this.updatedAt = LocalDateTime.now(); }
    public String getStatementImportId() { return statementImportId; }
    public void setStatementImportId(String statementImportId) { this.statementImportId = statementImportId; }
    public String getPasswordConfigId() { return passwordConfigId; }
    public void setPasswordConfigId(String passwordConfigId) { this.passwordConfigId = passwordConfigId; }
    public int getFailedAttempts() { return failedAttempts; }
    public void setFailedAttempts(int failedAttempts) { this.failedAttempts = failedAttempts; }
    public String getErrorCode() { return errorCode; }
    public void setErrorCode(String errorCode) { this.errorCode = errorCode; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
