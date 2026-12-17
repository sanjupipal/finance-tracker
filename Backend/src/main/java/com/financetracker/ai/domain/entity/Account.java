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
@Table(name = "accounts")
public class Account extends BaseEntity {

    @Column(name = "name", length = 100, nullable = false)
    private String name;

    @Column(name = "institution", length = 100, nullable = false)
    private String institution;

    @Column(name = "account_type", length = 50, nullable = false)
    private String accountType;

    @Column(name = "person_id", length = 36)
    private String personId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "person_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Person person;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "current_balance", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal currentBalance;

    @Column(name = "credit_limit", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal creditLimit;

    @Column(name = "include_in_safe_to_spend", nullable = false)
    private boolean includeInSafeToSpend = true;

    @Column(name = "balance_updated_at")
    private LocalDateTime balanceUpdatedAt;

    @Column(name = "last4", length = 4)
    private String last4;

    @Column(name = "display_name", length = 120)
    private String displayName;

    @Column(name = "account_group", length = 40)
    private String accountGroup = "PRIMARY";

    @Column(name = "include_in_net_worth", nullable = false)
    private boolean includeInNetWorth = true;

    @Column(name = "include_in_cash_flow", nullable = false)
    private boolean includeInCashFlow = true;

    @Column(name = "include_in_reports", nullable = false)
    private boolean includeInReports = true;

    @Column(name = "default_category_id", length = 50)
    private String defaultCategoryId;

    @Column(name = "sync_preference", length = 30)
    private String syncPreference = "AUTO";

    @Column(name = "low_balance_threshold", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal lowBalanceThreshold;

    protected Account() {}

    public Account(String id, String name, String institution, String accountType, String personId) {
        this.setId(id);
        this.name = name;
        this.institution = institution;
        this.accountType = accountType;
        this.personId = personId;
        this.active = true;
        this.includeInSafeToSpend = true;
    }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getInstitution() { return institution; }
    public void setInstitution(String institution) { this.institution = institution; }
    public String getAccountType() { return accountType; }
    public void setAccountType(String accountType) { this.accountType = accountType; }
    public String getPersonId() { return personId; }
    public void setPersonId(String personId) { this.personId = personId; }
    public Person getPerson() { return person; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public BigDecimal getCurrentBalance() { return currentBalance; }
    public void setCurrentBalance(BigDecimal currentBalance) {
        this.currentBalance = currentBalance;
        this.balanceUpdatedAt = LocalDateTime.now();
    }
    public BigDecimal getCreditLimit() { return creditLimit; }
    public void setCreditLimit(BigDecimal creditLimit) { this.creditLimit = creditLimit; }
    public boolean isIncludeInSafeToSpend() { return includeInSafeToSpend; }
    public void setIncludeInSafeToSpend(boolean includeInSafeToSpend) {
        this.includeInSafeToSpend = includeInSafeToSpend;
    }
    public LocalDateTime getBalanceUpdatedAt() { return balanceUpdatedAt; }
    public void setBalanceUpdatedAt(LocalDateTime balanceUpdatedAt) {
        this.balanceUpdatedAt = balanceUpdatedAt;
    }
    public String getLast4() { return last4; }
    public void setLast4(String last4) { this.last4 = last4; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getAccountGroup() { return accountGroup; }
    public void setAccountGroup(String accountGroup) { this.accountGroup = accountGroup; }
    public boolean isIncludeInNetWorth() { return includeInNetWorth; }
    public void setIncludeInNetWorth(boolean includeInNetWorth) { this.includeInNetWorth = includeInNetWorth; }
    public boolean isIncludeInCashFlow() { return includeInCashFlow; }
    public void setIncludeInCashFlow(boolean includeInCashFlow) { this.includeInCashFlow = includeInCashFlow; }
    public boolean isIncludeInReports() { return includeInReports; }
    public void setIncludeInReports(boolean includeInReports) { this.includeInReports = includeInReports; }
    public String getDefaultCategoryId() { return defaultCategoryId; }
    public void setDefaultCategoryId(String defaultCategoryId) { this.defaultCategoryId = defaultCategoryId; }
    public String getSyncPreference() { return syncPreference; }
    public void setSyncPreference(String syncPreference) { this.syncPreference = syncPreference; }
    public BigDecimal getLowBalanceThreshold() { return lowBalanceThreshold; }
    public void setLowBalanceThreshold(BigDecimal lowBalanceThreshold) { this.lowBalanceThreshold = lowBalanceThreshold; }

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
