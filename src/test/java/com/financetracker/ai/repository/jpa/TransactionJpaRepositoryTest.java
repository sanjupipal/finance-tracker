package com.financetracker.ai.repository.jpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.entity.Transaction;
import java.math.BigDecimal;
import java.time.LocalDateTime;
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
class TransactionJpaRepositoryTest {

    @Autowired
    private JpaTransactionRepository transactions;

    @Autowired
    private TestEntityManager em;

    private Transaction newTx(String status) {
        var tx = new Transaction("T-TX-" + UUID.randomUUID().toString().substring(0, 8),
            LocalDateTime.now(), new BigDecimal("450.00"), "EXPENSE", "SMS_IMPORT", status);
        tx.setMerchant("ZOMATO");
        tx.setCategoryId("W01");
        tx.setPersonId("P01");
        tx.setAccountId("A03");
        tx.setConfidence(new BigDecimal("0.9000"));
        return tx;
    }

    @Test
    void persistsAndReadsBackWithAssociations() {
        var saved = transactions.saveAndFlush(newTx("NEEDS_REVIEW"));
        em.clear(); // force fresh load so lazy associations resolve from the DB

        var found = transactions.findById(saved.getId());
        assertThat(found).isPresent();
        assertThat(found.get().getAmount()).isEqualByComparingTo(new BigDecimal("450.00"));
        // lazy read-model navigations resolve against seed data
        assertThat(found.get().getCategory().getName()).isEqualTo("Dining");
        assertThat(found.get().getPerson().getName()).isEqualTo("Person 1");
        assertThat(found.get().getAccount().getName()).isEqualTo("HDFC Credit Card");
    }

    @Test
    void findsByStatusAndMerchant() {
        transactions.saveAndFlush(newTx("NEEDS_REVIEW"));

        assertThat(transactions.findByStatus("NEEDS_REVIEW")).isNotEmpty();
        assertThat(transactions.findByMerchantContainingIgnoreCase("zom")).isNotEmpty();
    }

    @Test
    void fingerprintWindowFindsRecentDuplicate() {
        var tx = newTx("CONFIRMED");
        transactions.saveAndFlush(tx);

        var dups = transactions.findByAmountAndMerchantAndTxDateAfter(
            new BigDecimal("450.00"), "ZOMATO", LocalDateTime.now().minusHours(2));
        assertThat(dups).extracting(Transaction::getId).contains(tx.getId());

        var old = transactions.findByAmountAndMerchantAndTxDateAfter(
            new BigDecimal("450.00"), "ZOMATO", LocalDateTime.now().plusHours(1));
        assertThat(old).isEmpty();
    }

    @Test
    void statusTransitionPersists() {
        var saved = transactions.saveAndFlush(newTx("NEEDS_REVIEW"));
        saved.setStatus("CONFIRMED");
        transactions.saveAndFlush(saved);

        assertThat(transactions.findById(saved.getId()).get().getStatus()).isEqualTo("CONFIRMED");
    }
}
