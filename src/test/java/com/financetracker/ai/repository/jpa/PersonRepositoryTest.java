package com.financetracker.ai.repository.jpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.entity.Person;
import java.math.BigDecimal;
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
class PersonRepositoryTest {

    @Autowired
    private PersonRepository persons;

    @Test
    void persistsAndFindsPerson() {
        persons.saveAndFlush(new Person("T-P1", "Test Person", new BigDecimal("50000.00"), "INR"));

        var found = persons.findById("T-P1");
        assertThat(found).isPresent();
        assertThat(found.get().getMonthlyIncome()).isEqualByComparingTo(new BigDecimal("50000.00"));
        assertThat(found.get().isActive()).isTrue();
    }

    @Test
    void findsOnlyActivePersons() {
        persons.saveAndFlush(new Person("T-P2", "Active One", BigDecimal.ZERO, "INR"));
        var inactive = new Person("T-P3", "Inactive One", BigDecimal.ZERO, "INR");
        inactive.setActive(false);
        persons.saveAndFlush(inactive);

        assertThat(persons.findByActiveTrue())
                .extracting(Person::getId)
                .contains("T-P2", "P01", "P02")
                .doesNotContain("T-P3");
    }

    @Test
    void seedDataIsPresent() {
        assertThat(persons.findById("P01")).isPresent();
        assertThat(persons.count()).isGreaterThanOrEqualTo(2);
    }
}
