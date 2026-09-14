package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;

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

    protected Person() {}

    public Person(String id, String name, BigDecimal monthlyIncome, String currency) {
        this.setId(id);
        this.name = name;
        this.monthlyIncome = monthlyIncome;
        this.currency = currency;
        this.active = true;
    }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getMonthlyIncome() { return monthlyIncome; }
    public void setMonthlyIncome(BigDecimal monthlyIncome) { this.monthlyIncome = monthlyIncome; }
    public String getCurrency() { return currency; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}