package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.Category;
import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.domain.entity.Tag;
import com.financetracker.ai.dto.CreateAccountRequest;
import com.financetracker.ai.dto.CreatePersonRequest;
import com.financetracker.ai.dto.CreateRuleRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.Views.AccountView;
import com.financetracker.ai.dto.Views.CategoryView;
import com.financetracker.ai.dto.Views.PersonView;
import com.financetracker.ai.dto.Views.RuleView;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CategoryRepository;
import com.financetracker.ai.repository.jpa.MerchantRuleRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import com.financetracker.ai.repository.jpa.TagRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class ReferenceService {
    private final CategoryRepository categories;
    private final PersonRepository persons;
    private final AccountRepository accounts;
    private final MerchantRuleRepository rules;
    private TagRepository tagRepo;
    private JdbcTemplate jdbc;

    public ReferenceService(CategoryRepository categories, PersonRepository persons,
            AccountRepository accounts, MerchantRuleRepository rules) {
        this.categories = categories;
        this.persons = persons;
        this.accounts = accounts;
        this.rules = rules;
    }

    @Autowired(required = false)
    public void setHealthAndTagDeps(TagRepository tagRepo, JdbcTemplate jdbc) {
        this.tagRepo = tagRepo;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<String> tags() {
        return tagRepo == null ? List.of()
                : tagRepo.findAllByOrderByDisplayNameAsc().stream().map(Tag::getSlug).toList();
    }

    public boolean isDatabaseHealthy() {
        if (jdbc == null) return true;
        Integer one = jdbc.queryForObject("SELECT 1", Integer.class);
        return one != null && one == 1;
    }

    @Transactional(readOnly = true)
    public List<CategoryView> categories() {
        return categories.findAll().stream().map(DtoMapper::toView).toList();
    }

    @Transactional(readOnly = true)
    public List<PersonView> persons() {
        return persons.findByOwnerUserId(CurrentUser.requireUserId()).stream().filter(Person::isActive).map(DtoMapper::toView).toList();
    }

    @Transactional(readOnly = true)
    public List<AccountView> accounts() {
        return accounts.findByOwnerUserId(CurrentUser.requireUserId()).stream().filter(Account::isActive).map(DtoMapper::toView).toList();
    }

    @Transactional(readOnly = true)
    public List<RuleView> rules() {
        Map<String, String> catNames = categories.findAll().stream()
                .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
        return rules.findAll().stream()
                .map(r -> new RuleView(r.getId(), r.getPattern(), r.getMerchantName(),
                        r.getCategoryId(), catNames.getOrDefault(r.getCategoryId(), r.getCategoryId())))
                .toList();
    }

    @Transactional
    public PersonView createPerson(CreatePersonRequest req) {
        if (req.monthlyIncome() == null || req.monthlyIncome().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Income cannot be negative");
        }
        var person = new Person(UUID.randomUUID().toString(), req.name().trim(),
            req.monthlyIncome().setScale(2, RoundingMode.HALF_UP), "INR");
        return DtoMapper.toView(persons.save(person));
    }

    @Transactional
    public PersonView updatePerson(String id, CreatePersonRequest req) {
        Person p = OwnedAccess.require(persons.findById(id), Person::getOwnerUserId, "Person", id);
        if (req.monthlyIncome() == null || req.monthlyIncome().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Income cannot be negative");
        }
        p.setName(req.name().trim());
        p.setMonthlyIncome(req.monthlyIncome().setScale(2, RoundingMode.HALF_UP));
        return DtoMapper.toView(persons.save(p));
    }

    @Transactional
    public AccountView createAccount(CreateAccountRequest req) {
        String personId = req.personId() == null || req.personId().isBlank() ? null : req.personId();
        if (personId != null && !persons.existsByIdAndOwnerUserId(personId, CurrentUser.requireUserId())) {
            throw new IllegalArgumentException("Unknown person: " + personId);
        }
        var account = new Account(UUID.randomUUID().toString(), req.name().trim(),
            req.institution().trim(), req.accountType(), personId);
        if (req.currentBalance() != null) {
            account.setCurrentBalance(req.currentBalance().setScale(2, RoundingMode.HALF_UP));
        }
        if (req.creditLimit() != null) {
            account.setCreditLimit(req.creditLimit().setScale(2, RoundingMode.HALF_UP));
        }
        if (req.includeInSafeToSpend() != null) {
            account.setIncludeInSafeToSpend(req.includeInSafeToSpend());
        }
        return DtoMapper.toView(accounts.save(account));
    }

    @Transactional
    public AccountView updateAccount(String id, CreateAccountRequest req) {
        Account account = OwnedAccess.require(accounts.findById(id), Account::getOwnerUserId, "Account", id);
        String personId = req.personId() == null || req.personId().isBlank() ? null : req.personId();
        if (personId != null && !persons.existsByIdAndOwnerUserId(personId, CurrentUser.requireUserId())) {
            throw new IllegalArgumentException("Unknown person: " + personId);
        }
        account.setName(req.name().trim());
        account.setInstitution(req.institution().trim());
        account.setAccountType(req.accountType());
        account.setPersonId(personId);
        if (req.currentBalance() != null) {
            account.setCurrentBalance(req.currentBalance().setScale(2, RoundingMode.HALF_UP));
        }
        if (req.creditLimit() != null) {
            account.setCreditLimit(req.creditLimit().setScale(2, RoundingMode.HALF_UP));
        }
        if (req.includeInSafeToSpend() != null) {
            account.setIncludeInSafeToSpend(req.includeInSafeToSpend());
        }
        return DtoMapper.toView(accounts.save(account));
    }

    @Transactional
    public void archiveAccount(String id) {
        Account account = OwnedAccess.require(accounts.findById(id), Account::getOwnerUserId, "Account", id);
        account.setActive(false);
        account.setIncludeInSafeToSpend(false);
        accounts.save(account);
    }

    @Transactional
    public RuleView createRule(CreateRuleRequest req) {
        Category cat = categories.findById(req.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Unknown category: " + req.categoryId()));
        var rule = new MerchantRule(UUID.randomUUID().toString(), req.pattern().trim(),
            req.merchantName().trim(), req.categoryId());
        MerchantRule saved = rules.save(rule);
        return new RuleView(saved.getId(), saved.getPattern(), saved.getMerchantName(),
                saved.getCategoryId(), cat.getName());
    }

    @Transactional
    public RuleView updateRule(String id, CreateRuleRequest req) {
        MerchantRule rule = rules.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant rule not found: " + id));
        Category cat = categories.findById(req.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Unknown category: " + req.categoryId()));
        MerchantRule updated = new MerchantRule(
                rule.getId(), req.pattern().trim(), req.merchantName().trim(), req.categoryId());
        rules.save(updated);
        return new RuleView(updated.getId(), updated.getPattern(), updated.getMerchantName(),
                updated.getCategoryId(), cat.getName());
    }

    @Transactional
    public void deleteRule(String id) {
        if (!rules.existsById(id)) {
            throw new ResourceNotFoundException("Merchant rule not found: " + id);
        }
        rules.deleteById(id);
    }
}
