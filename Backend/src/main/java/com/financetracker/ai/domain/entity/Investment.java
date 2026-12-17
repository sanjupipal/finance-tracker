package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "investments")
public class Investment {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "name", length = 100, nullable = false)
    private String name;

    @Column(name = "type", length = 50, nullable = false)
    private String type;

    @Column(name = "contribution_amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal contributionAmount;

    @Column(name = "investment_date", nullable = false)
    private LocalDate investmentDate;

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

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    protected Investment() {}

    public Investment(String id, String name, String type, BigDecimal contributionAmount,
            LocalDate investmentDate, String personId) {
        this.id = id;
        this.name = name;
        this.type = type;
        this.contributionAmount = contributionAmount;
        this.investmentDate = investmentDate;
        this.personId = personId;
    }

    public String getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public BigDecimal getContributionAmount() { return contributionAmount; }
    public void setContributionAmount(BigDecimal contributionAmount) { this.contributionAmount = contributionAmount; }
    public LocalDate getInvestmentDate() { return investmentDate; }
    public void setInvestmentDate(LocalDate investmentDate) { this.investmentDate = investmentDate; }
    public String getPersonId() { return personId; }
    public void setPersonId(String personId) { this.personId = personId; }
    public Person getPerson() { return person; }
    public String getAccountId() { return accountId; }
    public void setAccountId(String accountId) { this.accountId = accountId; }
    public Account getAccount() { return account; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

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
