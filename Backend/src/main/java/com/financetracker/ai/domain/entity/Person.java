package com.financetracker.ai.domain.entity;

import com.financetracker.ai.config.CurrentUser;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "persons")
public class Person extends BaseEntity {

    @Column(name = "name", length = 100, nullable = false)
    private String name;

    @Column(name = "monthly_income", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal monthlyIncome = BigDecimal.ZERO;

    @Column(name = "currency", length = 3, nullable = false)
    private String currency = "INR";

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "relationship", length = 60)
    private String relationship = "MEMBER";

    @Column(name = "income_type", length = 30, nullable = false)
    private String incomeType = "FIXED_SALARY";

    @Column(name = "income_frequency", length = 20, nullable = false)
    private String incomeFrequency = "MONTHLY";

    @Column(name = "household_contribution_pct", columnDefinition = "DECIMAL(5, 2)")
    private BigDecimal householdContributionPct = new BigDecimal("100.00");

    @Column(name = "employment_status", length = 40)
    private String employmentStatus = "EMPLOYED";

    @Column(name = "is_primary", nullable = false)
    private boolean primaryMember = false;

    @Column(name = "notes", length = 500)
    private String notes;

    @Column(name = "archived_at")
    private LocalDateTime archivedAt;

    @Column(name = "owner_user_id", length = 36, updatable = false)
    private String ownerUserId;

    protected Person() {}

    public Person(String id, String name, BigDecimal monthlyIncome, String currency) {
        this.setId(id);
        this.name = name;
        this.monthlyIncome = monthlyIncome;
        this.currency = currency;
        this.active = true;
    }

    public String getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(String ownerUserId) { this.ownerUserId = ownerUserId; }

    @jakarta.persistence.PrePersist
    void assignOwnerFromSecurityContext() {
        if (ownerUserId == null) ownerUserId = CurrentUser.requireUserId();
    }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getMonthlyIncome() { return monthlyIncome; }
    public void setMonthlyIncome(BigDecimal monthlyIncome) { this.monthlyIncome = monthlyIncome; }
    public String getCurrency() { return currency; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public String getRelationship() { return relationship; }
    public void setRelationship(String relationship) { this.relationship = relationship; }
    public String getIncomeType() { return incomeType; }
    public void setIncomeType(String incomeType) { this.incomeType = incomeType; }
    public String getIncomeFrequency() { return incomeFrequency; }
    public void setIncomeFrequency(String incomeFrequency) { this.incomeFrequency = incomeFrequency; }
    public BigDecimal getHouseholdContributionPct() { return householdContributionPct; }
    public void setHouseholdContributionPct(BigDecimal v) { this.householdContributionPct = v; }
    public String getEmploymentStatus() { return employmentStatus; }
    public void setEmploymentStatus(String employmentStatus) { this.employmentStatus = employmentStatus; }
    public boolean isPrimaryMember() { return primaryMember; }
    public void setPrimaryMember(boolean primaryMember) { this.primaryMember = primaryMember; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public LocalDateTime getArchivedAt() { return archivedAt; }
    public void setArchivedAt(LocalDateTime archivedAt) { this.archivedAt = archivedAt; }
}
