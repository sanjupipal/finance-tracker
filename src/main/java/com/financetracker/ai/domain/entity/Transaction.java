package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "transactions")
public class Transaction extends BaseEntity {

    @Column(name = "tx_date", nullable = false)
    private LocalDateTime txDate;

    @Column(name = "amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal amount;

    @Column(name = "currency", length = 3, nullable = false)
    private String currency = "INR";

    @Column(name = "type", length = 30, nullable = false)
    private String type;

    @Column(name = "merchant", length = 150)
    private String merchant;

    @Column(name = "category_id", length = 50)
    private String categoryId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Category category;

    @Column(name = "person_id", length = 36)
    private String personId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "person_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Person person;

    @Column(name = "account_id", length = 36)
    private String accountId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Account account;

    @Column(name = "payment_method", length = 50)
    private String paymentMethod;

    @Column(name = "reference_id", length = 100)
    private String referenceId;

    @Column(name = "source", length = 50, nullable = false)
    private String source;

    @Column(name = "raw_message_id", length = 36)
    private String rawMessageId;

    @Column(name = "confidence", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal confidence = BigDecimal.ONE;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    protected Transaction() {}

    public Transaction(String id, LocalDateTime txDate, BigDecimal amount, String type,
            String source, String status) {
        this.setId(id);
        this.txDate = txDate;
        this.amount = amount;
        this.type = type;
        this.source = source;
        this.status = status;
    }

    public LocalDateTime getTxDate() { return txDate; }
    public BigDecimal getAmount() { return amount; }
    public String getCurrency() { return currency; }
    public String getType() { return type; }
    public String getMerchant() { return merchant; }
    public void setMerchant(String merchant) { this.merchant = merchant; }
    public String getCategoryId() { return categoryId; }
    public void setCategoryId(String categoryId) { this.categoryId = categoryId; }
    public Category getCategory() { return category; }
    public String getPersonId() { return personId; }
    public void setPersonId(String personId) { this.personId = personId; }
    public Person getPerson() { return person; }
    public String getAccountId() { return accountId; }
    public void setAccountId(String accountId) { this.accountId = accountId; }
    public Account getAccount() { return account; }
    public String getSource() { return source; }
    public String getRawMessageId() { return rawMessageId; }
    public void setRawMessageId(String rawMessageId) { this.rawMessageId = rawMessageId; }
    public BigDecimal getConfidence() { return confidence; }
    public void setConfidence(BigDecimal confidence) { this.confidence = confidence; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}