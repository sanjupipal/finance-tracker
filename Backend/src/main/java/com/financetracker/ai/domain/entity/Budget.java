package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "budgets")
public class Budget {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "category_id", length = 50, nullable = false)
    private String categoryId;

    @Column(name = "year_month", length = 7, nullable = false)
    private String yearMonth;

    @Column(name = "budget_amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal budgetAmount;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    protected Budget() {}

    public Budget(String id, String categoryId, String yearMonth, BigDecimal budgetAmount) {
        this.id = id;
        this.categoryId = categoryId;
        this.yearMonth = yearMonth;
        this.budgetAmount = budgetAmount;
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
    public String getCategoryId() { return categoryId; }
    public void setCategoryId(String categoryId) { this.categoryId = categoryId; }
    public String getYearMonth() { return yearMonth; }
    public void setYearMonth(String yearMonth) { this.yearMonth = yearMonth; }
    public BigDecimal getBudgetAmount() { return budgetAmount; }
    public void setBudgetAmount(BigDecimal budgetAmount) { this.budgetAmount = budgetAmount; }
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
