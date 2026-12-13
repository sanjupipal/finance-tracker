package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "merchant_rules")
public class MerchantRule {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "rule_name", length = 120)
    private String ruleName;

    @Column(name = "pattern", length = 150, nullable = false)
    private String pattern;

    @Column(name = "merchant_name", length = 150, nullable = false)
    private String merchantName;

    @Column(name = "category_id", length = 50)
    private String categoryId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Category category;

    @Column(name = "match_type", length = 30, nullable = false)
    private String matchType = "CONTAINS";

    @Column(name = "direction", length = 20)
    private String direction;

    @Column(name = "economic_class", length = 40)
    private String economicClass = "EXPENSE";

    @Column(name = "account_id", length = 36)
    private String accountId;

    @Column(name = "card_id", length = 36)
    private String cardId;

    @Column(name = "source_scope", length = 40)
    private String sourceScope = "ALL";

    @Column(name = "priority", nullable = false)
    private int priority = 50;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "confidence", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal confidence = new BigDecimal("0.9500");

    @Column(name = "match_count", nullable = false)
    private long matchCount = 0L;

    @Column(name = "last_matched_at")
    private LocalDateTime lastMatchedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    protected MerchantRule() {}

    public MerchantRule(String id, String pattern, String merchantName, String categoryId) {
        this.id = id;
        this.pattern = pattern;
        this.merchantName = merchantName;
        this.categoryId = categoryId;
    }

    public String getId() { return id; }
    public String getRuleName() { return ruleName; }
    public void setRuleName(String ruleName) { this.ruleName = ruleName; }
    public String getPattern() { return pattern; }
    public void setPattern(String pattern) { this.pattern = pattern; }
    public String getMerchantName() { return merchantName; }
    public void setMerchantName(String merchantName) { this.merchantName = merchantName; }
    public String getCategoryId() { return categoryId; }
    public void setCategoryId(String categoryId) { this.categoryId = categoryId; }
    public Category getCategory() { return category; }
    public String getMatchType() { return matchType; }
    public void setMatchType(String matchType) { this.matchType = matchType; }
    public String getDirection() { return direction; }
    public void setDirection(String direction) { this.direction = direction; }
    public String getEconomicClass() { return economicClass; }
    public void setEconomicClass(String economicClass) { this.economicClass = economicClass; }
    public String getAccountId() { return accountId; }
    public void setAccountId(String accountId) { this.accountId = accountId; }
    public String getCardId() { return cardId; }
    public void setCardId(String cardId) { this.cardId = cardId; }
    public String getSourceScope() { return sourceScope; }
    public void setSourceScope(String sourceScope) { this.sourceScope = sourceScope; }
    public int getPriority() { return priority; }
    public void setPriority(int priority) { this.priority = priority; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public BigDecimal getConfidence() { return confidence; }
    public void setConfidence(BigDecimal confidence) { this.confidence = confidence; }
    public long getMatchCount() { return matchCount; }
    public void setMatchCount(long matchCount) { this.matchCount = matchCount; }
    public LocalDateTime getLastMatchedAt() { return lastMatchedAt; }
    public void setLastMatchedAt(LocalDateTime lastMatchedAt) { this.lastMatchedAt = lastMatchedAt; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
