package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.financetracker.ai.dto.CreateGoalRequest;
import com.financetracker.ai.dto.CreateInvestmentRequest;
import com.financetracker.ai.repository.jpa.GoalRepository;
import com.financetracker.ai.repository.jpa.InvestmentRepository;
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
class InvestmentGoalServiceTest {

    @Autowired private InvestmentRepository investments;
    @Autowired private PersonRepository persons;
    @Autowired private GoalRepository goals;

    @Test
    void createInvestmentPersists() {
        var svc = new InvestmentService(investments, persons);
        var view = svc.create(new CreateInvestmentRequest("Test MF", "MUTUAL_FUND",
            new BigDecimal("5000"), LocalDate.now(), "P01", null));

        assertThat(view.name()).isEqualTo("Test MF");
        assertThat(svc.list()).extracting(i -> i.name()).contains("Test MF");
    }

    @Test
    void createInvestmentRejectsUnknownPerson() {
        var svc = new InvestmentService(investments, persons);
        assertThatThrownBy(() -> svc.create(new CreateInvestmentRequest("X", "SIP",
            new BigDecimal("100"), LocalDate.now(), "GHOST", null)))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void createGoalAndContribute() {
        var svc = new GoalService(goals);
        var created = svc.create(new CreateGoalRequest("Test Goal",
            new BigDecimal("50000"), new BigDecimal("5000"), null));

        assertThat(created.currentAmount()).isEqualByComparingTo(BigDecimal.ZERO);

        var after = svc.contribute(created.id(), new BigDecimal("5000"));
        assertThat(after.currentAmount()).isEqualByComparingTo(new BigDecimal("5000.00"));

        assertThatThrownBy(() -> svc.contribute(created.id(), new BigDecimal("-1")))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> svc.contribute("missing-" + UUID.randomUUID(), BigDecimal.ONE))
            .isInstanceOf(IllegalArgumentException.class);
    }
}
