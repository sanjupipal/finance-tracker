package com.financetracker.ai.repository.jpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.entity.Account;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.test.context.TestPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC"
})
class AccountRepositoryTest {

    @Autowired
    private AccountRepository accounts;

    @Autowired
    private TestEntityManager em;

    @Test
    void persistsAndNavigatesToPerson() {
        var acc = new Account("T-A-" + UUID.randomUUID().toString().substring(0, 8),
            "Test Wallet", "TestBank", "WALLET", "P02");
        accounts.saveAndFlush(acc);
        em.clear(); // force fresh load so lazy associations resolve from the DB

        var found = accounts.findById(acc.getId());
        assertThat(found).isPresent();
        assertThat(found.get().getPerson().getName()).isEqualTo("Person 2");
    }

    @Test
    void findsSeedAccountsByPerson() {
        assertThat(accounts.findByPersonId("P01"))
            .extracting(Account::getId)
            .contains("A01", "A03");
    }
}
