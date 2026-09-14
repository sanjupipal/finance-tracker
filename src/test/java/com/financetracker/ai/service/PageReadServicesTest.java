package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.financetracker.ai.domain.entity.Investment;
import com.financetracker.ai.dto.CreateAccountRequest;
import com.financetracker.ai.dto.CreatePersonRequest;
import com.financetracker.ai.dto.CreateRuleRequest;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CategoryRepository;
import com.financetracker.ai.repository.jpa.GoalRepository;
import com.financetracker.ai.repository.jpa.InvestmentRepository;
import com.financetracker.ai.repository.jpa.MerchantRuleRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.TestPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC"
})
class PageReadServicesTest {

    @Autowired private CategoryRepository categories;
    @Autowired private PersonRepository persons;
    @Autowired private AccountRepository accounts;
    @Autowired private MerchantRuleRepository rules;
    @Autowired private InvestmentRepository investments;
    @Autowired private GoalRepository goals;

    @Test
    void referenceServiceExposesSeedData() {
        var svc = new ReferenceService(categories, persons, accounts, rules);
        assertThat(svc.categories()).extracting(c -> c.id()).contains("N01", "W01", "I02");
        assertThat(svc.persons()).extracting(p -> p.id()).contains("P01", "P02");
        assertThat(svc.accounts()).extracting(a -> a.id()).contains("A01", "A02", "A03");
        assertThat(svc.rules()).extracting(r -> r.pattern()).contains("ZOMATO");
    }

    @Test
    void investmentServiceListsNewestFirst() {
        var svc = new InvestmentService(investments, persons);
        investments.saveAndFlush(new Investment(
            "T-IV-" + UUID.randomUUID().toString().substring(0, 8),
            "Old SIP", "SIP", new BigDecimal("1000.00"), LocalDate.now().minusDays(30), "P01"));
        investments.saveAndFlush(new Investment(
            "T-IV-" + UUID.randomUUID().toString().substring(0, 8),
            "New SIP", "SIP", new BigDecimal("2000.00"), LocalDate.now(), "P01"));

        var list = svc.list();
        assertThat(list).extracting(i -> i.name()).contains("Old SIP", "New SIP");
        assertThat(list.get(0).investmentDate()).isAfterOrEqualTo(list.get(list.size() - 1).investmentDate());
    }

    @Test
    void goalServiceListsSeedGoal() {
        var svc = new GoalService(goals);
        assertThat(svc.list()).extracting(g -> g.id()).contains("G01");
    }

    @Test
    void referenceWritesValidateAndPersist() {
        var svc = new ReferenceService(categories, persons, accounts, rules);

        var person = svc.createPerson(new CreatePersonRequest("Ref Test", new BigDecimal("10000")));
        assertThat(svc.persons()).extracting(p -> p.id()).contains(person.id());

        var account = svc.createAccount(new CreateAccountRequest("Ref Acct", "RefBank", "BANK", person.id()));
        assertThat(svc.accounts()).extracting(a -> a.id()).contains(account.id());

        var rule = svc.createRule(new CreateRuleRequest("REFPAT", "REF MERCHANT", "W03"));
        assertThat(svc.rules()).extracting(r -> r.pattern()).contains("REFPAT");

        assertThatThrownBy(() -> svc.createAccount(
            new CreateAccountRequest("Bad", "B", "BANK", "ghost-person")))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> svc.createRule(
            new CreateRuleRequest("X", "Y", "ghost-cat")))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> svc.createPerson(
            new CreatePersonRequest("Neg", new BigDecimal("-1"))))
            .isInstanceOf(IllegalArgumentException.class);
    }
}
