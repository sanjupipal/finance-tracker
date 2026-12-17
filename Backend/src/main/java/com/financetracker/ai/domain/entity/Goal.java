package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "goals")
public class Goal {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "name", length = 100, nullable = false)
    private String name;

    @Column(name = "target_amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal targetAmount;

    @Column(name = "current_amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal currentAmount = BigDecimal.ZERO;

    @Column(name = "monthly_contribution", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal monthlyContribution = BigDecimal.ZERO;

    @Column(name = "target_date")
    private LocalDate targetDate;

    @Column(name = "status", length = 30, nullable = false)
    private String status = "ACTIVE";

    protected Goal() {}

    public Goal(String id, String name, BigDecimal targetAmount) {
        this.id = id;
        this.name = name;
        this.targetAmount = targetAmount;
    }

    public String getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getTargetAmount() { return targetAmount; }
    public void setTargetAmount(BigDecimal targetAmount) { this.targetAmount = targetAmount; }
    public BigDecimal getCurrentAmount() { return currentAmount; }
    public void setCurrentAmount(BigDecimal currentAmount) { this.currentAmount = currentAmount; }
    public BigDecimal getMonthlyContribution() { return monthlyContribution; }
    public void setMonthlyContribution(BigDecimal v) { this.monthlyContribution = v; }
    public LocalDate getTargetDate() { return targetDate; }
    public void setTargetDate(LocalDate targetDate) { this.targetDate = targetDate; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

  @Column(name = "owner_user_id", length = 36, updatable = false)
  private String ownerUserId;

  public String getOwnerUserId() {
    return ownerUserId;
  }

  public void setOwnerUserId(String ownerUserId) {
    this.ownerUserId = ownerUserId;
  }

  @jakarta.persistence.PrePersist
  void assignOwnerFromSecurityContext() {
    if (ownerUserId == null) {
      ownerUserId = com.financetracker.ai.config.CurrentUser.requireUserId();
    }
  }
}
