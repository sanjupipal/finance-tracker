package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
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

    @Column(name = "access_token", columnDefinition = "TEXT")
    private String accessToken;

    @Column(name = "refresh_token", columnDefinition = "TEXT")
    private String refreshToken;

    @Column(name = "scopes", columnDefinition = "TEXT")
    private String scopes;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "last_sync_time")
    private LocalDateTime lastSyncTime;

    @Column(name = "sync_checkpoint", length = 255)
    private String syncCheckpoint;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected MailboxConnection() {}

    public MailboxConnection(String id, String provider, String providerAccountId, String accessToken, String refreshToken, String scopes, String status) {
        this.id = id;
        this.provider = provider;
        this.providerAccountId = providerAccountId;
        this.accessToken = accessToken;
        this.refreshToken = refreshToken;
        this.scopes = scopes;
        this.status = status;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getProvider() { return provider; }
    public String getProviderAccountId() { return providerAccountId; }
    public String getAccessToken() { return accessToken; }
    public String getRefreshToken() { return refreshToken; }
    public String getScopes() { return scopes; }
    public String getStatus() { return status; }
    public LocalDateTime getLastSyncTime() { return lastSyncTime; }
    public String getSyncCheckpoint() { return syncCheckpoint; }
    public LocalDateTime getCreatedAt() { return createdAt; }

    public void setProviderAccountId(String providerAccountId) { this.providerAccountId = providerAccountId; }
    public void setStatus(String status) { this.status = status; }
    public void setLastSyncTime(LocalDateTime lastSyncTime) { this.lastSyncTime = lastSyncTime; }
    public void setSyncCheckpoint(String syncCheckpoint) { this.syncCheckpoint = syncCheckpoint; }
    public void setAccessToken(String accessToken) { this.accessToken = accessToken; }
    public void setRefreshToken(String refreshToken) { this.refreshToken = refreshToken; }
    public void setScopes(String scopes) { this.scopes = scopes; }
}
