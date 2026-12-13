package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "transaction_splits")
public class TransactionSplit {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "transaction_id", length = 36, nullable = false)
    private String transactionId;

    @Column(name = "category_id", length = 50)
    private String categoryId;

    @Column(name = "amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal amount;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected TransactionSplit() {}

    public TransactionSplit(String id, String transactionId, String categoryId, BigDecimal amount, String notes) {
        this.id = id;
        this.transactionId = transactionId;
        this.categoryId = categoryId;
        this.amount = amount;
        this.notes = notes;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getTransactionId() { return transactionId; }
    public String getCategoryId() { return categoryId; }
    public BigDecimal getAmount() { return amount; }
    public String getNotes() { return notes; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
