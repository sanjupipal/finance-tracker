package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

/**
 * AES-256-GCM encrypted bank/card PDF statement password rule.
 * Never logs or exposes {@code encryptedSecret}.
 */
@Entity
@Table(name = "bank_pdf_password_configs")
public class BankPdfPasswordConfig {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "person_id", length = 36)
    private String personId;

    @Column(name = "bank_key", length = 80, nullable = false)
    private String bankKey;

    @Column(name = "bank_display_name", length = 120, nullable = false)
    private String bankDisplayName;

    @Column(name = "statement_kind", length = 30, nullable = false)
    private String statementKind = "BANK";

    @Column(name = "account_last4", length = 8)
    private String accountLast4;

    @Column(name = "password_mode", length = 30, nullable = false)
    private String passwordMode = "MANUAL";

    @Column(name = "template_code", length = 60)
    private String templateCode;

    @Column(name = "encrypted_secret", columnDefinition = "TEXT", nullable = false)
    private String encryptedSecret;

    @Column(name = "key_version", nullable = false)
    private int keyVersion = 1;

    @Column(name = "masked_hint", length = 32, nullable = false)
    private String maskedHint = "••••";

    @Column(name = "enabled", nullable = false)
    private boolean enabled = true;

    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts = 0;

    @Column(name = "max_attempts", nullable = false)
    private int maxAttempts = 5;

    @Column(name = "locked_until")
    private LocalDateTime lockedUntil;

    @Column(name = "last_used_at")
    private LocalDateTime lastUsedAt;

    @Column(name = "last_status", length = 40)
    private String lastStatus;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    protected BankPdfPasswordConfig() {}

    public BankPdfPasswordConfig(String id, String bankKey, String bankDisplayName,
                                 String statementKind, String passwordMode, String encryptedSecret) {
        this.id = id;
        this.bankKey = bankKey;
        this.bankDisplayName = bankDisplayName;
        this.statementKind = statementKind;
        this.passwordMode = passwordMode;
        this.encryptedSecret = encryptedSecret;
        this.createdAt = LocalDateTime.now();
        this.updatedAt = this.createdAt;
    }

    public String getId() { return id; }
    public String getPersonId() { return personId; }
    public void setPersonId(String personId) { this.personId = personId; }
    public String getBankKey() { return bankKey; }
    public void setBankKey(String bankKey) { this.bankKey = bankKey; }
    public String getBankDisplayName() { return bankDisplayName; }
    public void setBankDisplayName(String bankDisplayName) { this.bankDisplayName = bankDisplayName; }
    public String getStatementKind() { return statementKind; }
    public void setStatementKind(String statementKind) { this.statementKind = statementKind; }
    public String getAccountLast4() { return accountLast4; }
    public void setAccountLast4(String accountLast4) { this.accountLast4 = accountLast4; }
    public String getPasswordMode() { return passwordMode; }
    public void setPasswordMode(String passwordMode) { this.passwordMode = passwordMode; }
    public String getTemplateCode() { return templateCode; }
    public void setTemplateCode(String templateCode) { this.templateCode = templateCode; }
    public String getEncryptedSecret() { return encryptedSecret; }
    public void setEncryptedSecret(String encryptedSecret) { this.encryptedSecret = encryptedSecret; }
    public int getKeyVersion() { return keyVersion; }
    public void setKeyVersion(int keyVersion) { this.keyVersion = keyVersion; }
    public String getMaskedHint() { return maskedHint; }
    public void setMaskedHint(String maskedHint) { this.maskedHint = maskedHint; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public int getFailedAttempts() { return failedAttempts; }
    public void setFailedAttempts(int failedAttempts) { this.failedAttempts = failedAttempts; }
    public int getMaxAttempts() { return maxAttempts; }
    public void setMaxAttempts(int maxAttempts) { this.maxAttempts = maxAttempts; }
    public LocalDateTime getLockedUntil() { return lockedUntil; }
    public void setLockedUntil(LocalDateTime lockedUntil) { this.lockedUntil = lockedUntil; }
    public LocalDateTime getLastUsedAt() { return lastUsedAt; }
    public void setLastUsedAt(LocalDateTime lastUsedAt) { this.lastUsedAt = lastUsedAt; }
    public String getLastStatus() { return lastStatus; }
    public void setLastStatus(String lastStatus) { this.lastStatus = lastStatus; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    @Override
    public String toString() {
        return "BankPdfPasswordConfig{id=" + id + ", bankKey=" + bankKey
                + ", statementKind=" + statementKind + ", keyVersion=" + keyVersion + "}";
    }
}
