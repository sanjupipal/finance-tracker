package com.financetracker.ai.domain.entity;

import com.financetracker.ai.config.EncryptedTokenConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "mailbox_connections")
public class MailboxConnection {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "provider", length = 50, nullable = false)
    private String provider;

    @Column(name = "provider_account_id", length = 255)
    private String providerAccountId;

    @Column(name = "person_id", length = 36)
    private String personId;

    @Column(name = "label", length = 100)
    private String label;

    @Convert(converter = EncryptedTokenConverter.class)
    @Column(name = "access_token", columnDefinition = "TEXT")
    private String accessToken;

    @Convert(converter = EncryptedTokenConverter.class)
    @Column(name = "refresh_token", columnDefinition = "TEXT")
    private String refreshToken;

    @Column(name = "token_key_version", nullable = false)
    private int tokenKeyVersion = 1;

    @Column(name = "scopes", columnDefinition = "TEXT")
    private String scopes;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "last_sync_time")
    private LocalDateTime lastSyncTime;

    @Column(name = "sync_checkpoint", length = 255)
    private String syncCheckpoint;

    @Column(name = "history_id", length = 100)
    private String historyId;

    @Column(name = "last_error_code", length = 100)
    private String lastErrorCode;

    @Column(name = "last_error_message", columnDefinition = "TEXT")
    private String lastErrorMessage;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "sync_paused", nullable = false)
    private boolean syncPaused = false;

    @Column(name = "last_checkpoint_at")
    private LocalDateTime lastCheckpointAt;

    @Column(name = "total_synced_messages", nullable = false)
    private long totalSyncedMessages = 0L;

    protected MailboxConnection() {}

    public MailboxConnection(String id, String provider, String providerAccountId, String accessToken,
                             String refreshToken, String scopes, String status) {
        this.id = id;
        this.provider = provider;
        this.providerAccountId = providerAccountId;
        this.accessToken = accessToken;
        this.refreshToken = refreshToken;
        this.scopes = scopes;
        this.status = status;
        this.createdAt = LocalDateTime.now();
        this.updatedAt = this.createdAt;
    }

    public String getId() { return id; }
    public String getProvider() { return provider; }
    public String getProviderAccountId() { return providerAccountId; }
    public String getPersonId() { return personId; }
    public String getLabel() { return label; }
    public String getAccessToken() { return accessToken; }
    public String getRefreshToken() { return refreshToken; }
    public int getTokenKeyVersion() { return tokenKeyVersion; }
    public String getScopes() { return scopes; }
    public String getStatus() { return status; }
    public LocalDateTime getLastSyncTime() { return lastSyncTime; }
    public String getSyncCheckpoint() { return syncCheckpoint; }
    public String getHistoryId() { return historyId; }
    public String getLastErrorCode() { return lastErrorCode; }
    public String getLastErrorMessage() { return lastErrorMessage; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }

    public void setProviderAccountId(String providerAccountId) { this.providerAccountId = providerAccountId; }
    public void setPersonId(String personId) { this.personId = personId; }
    public void setLabel(String label) { this.label = label; }
    public void setStatus(String status) { this.status = status; this.updatedAt = LocalDateTime.now(); }
    public void setLastSyncTime(LocalDateTime lastSyncTime) { this.lastSyncTime = lastSyncTime; }
    public void setSyncCheckpoint(String syncCheckpoint) { this.syncCheckpoint = syncCheckpoint; }
    public void setHistoryId(String historyId) { this.historyId = historyId; }
    public void setLastErrorCode(String lastErrorCode) { this.lastErrorCode = lastErrorCode; }
    public void setLastErrorMessage(String lastErrorMessage) { this.lastErrorMessage = lastErrorMessage; }
    public void setAccessToken(String accessToken) { this.accessToken = accessToken; }
    public void setRefreshToken(String refreshToken) { this.refreshToken = refreshToken; }
    public void setTokenKeyVersion(int tokenKeyVersion) { this.tokenKeyVersion = tokenKeyVersion; }
    public void setScopes(String scopes) { this.scopes = scopes; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public boolean isSyncPaused() { return syncPaused; }
    public void setSyncPaused(boolean syncPaused) { this.syncPaused = syncPaused; }
    public LocalDateTime getLastCheckpointAt() { return lastCheckpointAt; }
    public void setLastCheckpointAt(LocalDateTime lastCheckpointAt) { this.lastCheckpointAt = lastCheckpointAt; }
    public long getTotalSyncedMessages() { return totalSyncedMessages; }
    public void setTotalSyncedMessages(long totalSyncedMessages) { this.totalSyncedMessages = totalSyncedMessages; }
}
