package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "merchant_rule_history")
public class MerchantRuleHistory {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "rule_id", length = 36, nullable = false)
    private String ruleId;

    @Column(name = "version_number", nullable = false)
    private int versionNumber;

    @Column(name = "pattern", length = 150, nullable = false)
    private String pattern;

    @Column(name = "match_type", length = 30, nullable = false)
    private String matchType;

    @Column(name = "merchant_name", length = 150, nullable = false)
    private String merchantName;

    @Column(name = "category_id", length = 50)
    private String categoryId;

    @Column(name = "economic_class", length = 40)
    private String economicClass;

    @Column(name = "priority", nullable = false)
    private int priority;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "change_summary", length = 255)
    private String changeSummary;

    @Column(name = "changed_at", nullable = false)
    private LocalDateTime changedAt = LocalDateTime.now();
}
