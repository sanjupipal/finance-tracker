package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.repository.jpa.GoalRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import org.junit.jupiter.api.BeforeEach;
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
class DashboardServiceTest {

    @Autowired private JpaTransactionRepository transactions;
    @Autowired private GoalRepository goals;

    private DashboardService service;

    @BeforeEach
    void setUp() {
        service = new DashboardService(transactions, goals);
    }

    @Test
    void goalsReturnsSeedGoalAsDto() {
        assertThat(service.goals()).extracting(g -> g.id()).contains("G01");
        var home = service.goals().stream().filter(g -> g.id().equals("G01")).findFirst().get();
        assertThat(home.name()).isEqualTo("Home Down Payment");
        assertThat(home.targetAmount()).isNotNull();
    }

    @Test
    void recentTransactionsRespectsLimit() {
        assertThat(service.recentTransactions(2)).hasSizeLessThanOrEqualTo(2);
    }
}
