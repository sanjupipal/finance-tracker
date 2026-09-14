package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.dto.CreateAccountRequest;
import com.financetracker.ai.dto.CreatePersonRequest;
import com.financetracker.ai.dto.CreateRuleRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.Views.AccountView;
import com.financetracker.ai.dto.Views.CategoryView;
import com.financetracker.ai.dto.Views.PersonView;
import com.financetracker.ai.dto.Views.RuleView;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CategoryRepository;
import com.financetracker.ai.repository.jpa.MerchantRuleRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class ReferenceService {
    private final CategoryRepository categories;
    private final PersonRepository persons;
    private final AccountRepository accounts;
    private final MerchantRuleRepository rules;

    public ReferenceService(CategoryRepository categories, PersonRepository persons,
            AccountRepository accounts, MerchantRuleRepository rules) {
        this.categories = categories;
        this.persons = persons;
        this.accounts = accounts;
        this.rules = rules;
    }

    @Transactional(readOnly = true)
    public List<CategoryView> categories() {
        return categories.findAll().stream().map(DtoMapper::toView).toList();
    }

    @Transactional(readOnly = true)
    public List<PersonView> persons() {
        return persons.findAll().stream().map(DtoMapper::toView).toList();
    }

    @Transactional(readOnly = true)
    public List<AccountView> accounts() {
        return accounts.findAll().stream().map(DtoMapper::toView).toList();
    }

    @Transactional(readOnly = true)
    public List<RuleView> rules() {
        return rules.findAll().stream().map(DtoMapper::toView).toList();
    }

    @Transactional
    public PersonView createPerson(CreatePersonRequest req) {
        if (req.monthlyIncome() == null
                || req.monthlyIncome().compareTo(java.math.BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Income cannot be negative");
        }
        var person = new Person(UUID.randomUUID().toString(), req.name(),
            req.monthlyIncome().setScale(2, RoundingMode.HALF_UP), "INR");
        return DtoMapper.toView(persons.save(person));
    }

    @Transactional
    public AccountView createAccount(CreateAccountRequest req) {
        String personId = req.personId() == null || req.personId().isBlank() ? null : req.personId();
        if (personId != null && !persons.existsById(personId)) {
            throw new IllegalArgumentException("Unknown person: " + personId);
        }
        var account = new Account(UUID.randomUUID().toString(), req.name(),
            req.institution(), req.accountType(), personId);
        return DtoMapper.toView(accounts.save(account));
    }

    @Transactional
    public RuleView createRule(CreateRuleRequest req) {
        if (!categories.existsById(req.categoryId())) {
            throw new IllegalArgumentException("Unknown category: " + req.categoryId());
        }
        var rule = new MerchantRule(UUID.randomUUID().toString(), req.pattern(),
            req.merchantName(), req.categoryId());
        return DtoMapper.toView(rules.save(rule));
    }
}
