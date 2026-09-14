package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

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

    protected Account() {}

    public Account(String id, String name, String institution, String accountType, String personId) {
        this.setId(id);
        this.name = name;
        this.institution = institution;
        this.accountType = accountType;
        this.personId = personId;
        this.active = true;
    }

    public String getName() { return name; }
    public String getInstitution() { return institution; }
    public String getAccountType() { return accountType; }
    public String getPersonId() { return personId; }
    public Person getPerson() { return person; }
    public boolean isActive() { return active; }
}