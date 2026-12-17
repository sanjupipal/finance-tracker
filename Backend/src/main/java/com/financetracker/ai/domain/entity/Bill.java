package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "bills")
public class Bill {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "name", length = 150, nullable = false)
    private String name;

    @Column(name = "merchant_pattern", length = 150)
    private String merchantPattern;

    @Column(name = "amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal amount;

    @Column(name = "is_variable_amount", nullable = false)
    private boolean variableAmount = false;

    @Column(name = "currency", length = 3, nullable = false)
    private String currency = "INR";

    @Column(name = "cadence", length = 20, nullable = false)
    private String cadence = "MONTHLY";

    @Column(name = "due_day")
    private Integer dueDay;

    @Column(name = "next_due_date", nullable = false)
    private LocalDate nextDueDate;

    @Column(name = "category_id", length = 50)
    private String categoryId;

    @Column(name = "account_id", length = 36)
    private String accountId;

    @Column(name = "source_document_id", length = 36)
    private String sourceDocumentId;

    @Column(name = "auto_pay", nullable = false)
    private boolean autoPay = false;

    @Column(name = "status", length = 20, nullable = false)
    private String status = "UPCOMING";

    @Column(name = "last_paid_tx_id", length = 36)
    private String lastPaidTxId;

    @Column(name = "last_paid_date")
    private LocalDate lastPaidDate;

    @Column(name = "reminder_days_before", nullable = false)
    private int reminderDaysBefore = 3;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    protected Bill() {}

    public Bill(String id, String name, BigDecimal amount, String cadence, LocalDate nextDueDate) {
        this.id = id;
        this.name = name;
        this.amount = amount;
        this.cadence = cadence != null ? cadence : "MONTHLY";
        this.nextDueDate = nextDueDate;
    }

    @PrePersist
    void onCreate() {
        assignOwnerFromSecurityContext();
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getMerchantPattern() { return merchantPattern; }
    public void setMerchantPattern(String merchantPattern) { this.merchantPattern = merchantPattern; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public boolean isVariableAmount() { return variableAmount; }
    public void setVariableAmount(boolean variableAmount) { this.variableAmount = variableAmount; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getCadence() { return cadence; }
    public void setCadence(String cadence) { this.cadence = cadence; }
    public Integer getDueDay() { return dueDay; }
    public void setDueDay(Integer dueDay) { this.dueDay = dueDay; }
    public LocalDate getNextDueDate() { return nextDueDate; }
    public void setNextDueDate(LocalDate nextDueDate) { this.nextDueDate = nextDueDate; }
    public String getCategoryId() { return categoryId; }
    public void setCategoryId(String categoryId) { this.categoryId = categoryId; }
    public String getAccountId() { return accountId; }
    public void setAccountId(String accountId) { this.accountId = accountId; }
    public String getSourceDocumentId() { return sourceDocumentId; }
    public void setSourceDocumentId(String sourceDocumentId) { this.sourceDocumentId = sourceDocumentId; }
    public boolean isAutoPay() { return autoPay; }
    public void setAutoPay(boolean autoPay) { this.autoPay = autoPay; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getLastPaidTxId() { return lastPaidTxId; }
    public void setLastPaidTxId(String lastPaidTxId) { this.lastPaidTxId = lastPaidTxId; }
    public LocalDate getLastPaidDate() { return lastPaidDate; }
    public void setLastPaidDate(LocalDate lastPaidDate) { this.lastPaidDate = lastPaidDate; }
    public int getReminderDaysBefore() { return reminderDaysBefore; }
    public void setReminderDaysBefore(int reminderDaysBefore) { this.reminderDaysBefore = reminderDaysBefore; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }

  @Column(name = "owner_user_id", length = 36, updatable = false)
  private String ownerUserId;

  public String getOwnerUserId() {
    return ownerUserId;
  }

  public void setOwnerUserId(String ownerUserId) {
    this.ownerUserId = ownerUserId;
  }

  void assignOwnerFromSecurityContext() {
    if (ownerUserId == null) {
      ownerUserId = com.financetracker.ai.config.CurrentUser.requireUserId();
    }
  }
}
