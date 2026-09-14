package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "merchant_rules")
public class MerchantRule {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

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

    protected MerchantRule() {}

    public MerchantRule(String id, String pattern, String merchantName, String categoryId) {
        this.id = id;
        this.pattern = pattern;
        this.merchantName = merchantName;
        this.categoryId = categoryId;
    }

    public String getId() { return id; }
    public String getPattern() { return pattern; }
    public String getMerchantName() { return merchantName; }
    public String getCategoryId() { return categoryId; }
    public Category getCategory() { return category; }
    public String getMatchType() { return matchType; }
}
