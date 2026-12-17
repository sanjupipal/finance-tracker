package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "credit_cards")
public class CreditCard {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "card_name", length = 255, nullable = false)
    private String cardName;

    @Column(name = "bank_name", length = 255, nullable = false)
    private String bankName;

    @Column(name = "holder_name", length = 100, nullable = false)
    private String holderName;

    @Column(name = "card_network", length = 50, nullable = false)
    private String cardNetwork;

    @Column(name = "last4", length = 4, nullable = false)
    private String last4;

    @Column(name = "expiry_date", length = 10)
    private String expiryDate;

    @Column(name = "annual_fee", columnDefinition = "DECIMAL(12, 2)")
    private BigDecimal annualFee = BigDecimal.ZERO;

    @Column(name = "billing_cycle_day")
    private Integer billingCycleDay;

    @Column(name = "status", length = 30, nullable = false)
    private String status = "ACTIVE";

    @Column(name = "reward_rules", columnDefinition = "TEXT")
    private String rewardRules;

    @Column(name = "account_id", length = 36)
    private String accountId;

    @Column(name = "statement_balance", columnDefinition = "DECIMAL(12, 2)")
    private BigDecimal statementBalance = BigDecimal.ZERO;

    @Column(name = "min_due", columnDefinition = "DECIMAL(12, 2)")
    private BigDecimal minDue = BigDecimal.ZERO;

    @Column(name = "due_day")
    private Integer dueDay;

    @Column(name = "credit_limit", columnDefinition = "DECIMAL(12, 2)")
    private BigDecimal creditLimit;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "warning_threshold_pct", nullable = false)
    private int warningThresholdPct = 75;

    @Column(name = "default_payment_account_id", length = 36)
    private String defaultPaymentAccountId;

    @Column(name = "reminder_enabled", nullable = false)
    private boolean reminderEnabled = true;

    protected CreditCard() {}

    public CreditCard(String id, String cardName, String bankName, String holderName,
                      String cardNetwork, String last4, String expiryDate,
                      BigDecimal annualFee, Integer billingCycleDay, String status, String rewardRules) {
        this.id = id;
        this.cardName = cardName;
        this.bankName = bankName;
        this.holderName = holderName;
        this.cardNetwork = cardNetwork;
        this.last4 = last4;
        this.expiryDate = expiryDate;
        if (annualFee != null) this.annualFee = annualFee;
        this.billingCycleDay = billingCycleDay;
        if (status != null) this.status = status;
        this.rewardRules = rewardRules;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getCardName() { return cardName; }
    public String getBankName() { return bankName; }
    public String getHolderName() { return holderName; }
    public String getCardNetwork() { return cardNetwork; }
    public String getLast4() { return last4; }
    public String getExpiryDate() { return expiryDate; }
    public BigDecimal getAnnualFee() { return annualFee; }
    public Integer getBillingCycleDay() { return billingCycleDay; }
    public String getStatus() { return status; }
    public String getRewardRules() { return rewardRules; }
    public String getAccountId() { return accountId; }
    public BigDecimal getStatementBalance() { return statementBalance; }
    public BigDecimal getMinDue() { return minDue; }
    public Integer getDueDay() { return dueDay; }
    public BigDecimal getCreditLimit() { return creditLimit; }
    public LocalDateTime getCreatedAt() { return createdAt; }

    public void setCardName(String cardName) { this.cardName = cardName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public void setHolderName(String holderName) { this.holderName = holderName; }
    public void setCardNetwork(String cardNetwork) { this.cardNetwork = cardNetwork; }
    public void setLast4(String last4) { this.last4 = last4; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }
    public void setAnnualFee(BigDecimal annualFee) { this.annualFee = annualFee; }
    public void setBillingCycleDay(Integer billingCycleDay) { this.billingCycleDay = billingCycleDay; }
    public void setStatus(String status) { this.status = status; }
    public void setRewardRules(String rewardRules) { this.rewardRules = rewardRules; }
    public void setAccountId(String accountId) { this.accountId = accountId; }
    public void setStatementBalance(BigDecimal statementBalance) { this.statementBalance = statementBalance; }
    public void setMinDue(BigDecimal minDue) { this.minDue = minDue; }
    public void setDueDay(Integer dueDay) { this.dueDay = dueDay; }
    public void setCreditLimit(BigDecimal creditLimit) { this.creditLimit = creditLimit; }
    public int getWarningThresholdPct() { return warningThresholdPct; }
    public void setWarningThresholdPct(int v) { this.warningThresholdPct = v; }
    public String getDefaultPaymentAccountId() { return defaultPaymentAccountId; }
    public void setDefaultPaymentAccountId(String id) { this.defaultPaymentAccountId = id; }
    public boolean isReminderEnabled() { return reminderEnabled; }
    public void setReminderEnabled(boolean reminderEnabled) { this.reminderEnabled = reminderEnabled; }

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
