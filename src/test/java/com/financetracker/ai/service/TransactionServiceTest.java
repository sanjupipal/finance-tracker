package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.dto.CreateTransactionRequest;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.TransactionRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC"
})
class TransactionServiceTest {

    @Autowired private JdbcTemplate jdbc;
    @Autowired private JpaTransactionRepository jpa;

    private TransactionService service;

    @BeforeEach
    void setUp() {
        service = new TransactionService(new TransactionRepository(jdbc), jpa,
            new ReferenceRepository(jdbc));
    }

    private String insertReviewTx() {
        String id = "T-SVC-" + UUID.randomUUID().toString().substring(0, 8);
        var tx = new Transaction(id, LocalDateTime.now(), new BigDecimal("999.00"),
            "EXPENSE", "SMS_IMPORT", "NEEDS_REVIEW");
        tx.setMerchant("TESTMERCHANT");
        jpa.saveAndFlush(tx);
        return id;
    }

    @Test
    void approveTransitionsReviewToConfirmed() {
        String id = insertReviewTx();
        service.approve(id);
        assertThat(service.findById(id)).isPresent();
        assertThat(service.findById(id).get().status()).isEqualTo("CONFIRMED");
        assertThat(service.reviewQueue()).extracting(r -> r.id()).doesNotContain(id);
    }

    @Test
    void rejectTransitionsReviewToRejected() {
        String id = insertReviewTx();
        service.reject(id);
        assertThat(service.findById(id).get().status()).isEqualTo("REJECTED");
    }

    @Test
    void recategorizeSetsCategoryAndConfirms() {
        String id = insertReviewTx();
        service.recategorize(id, "W02");
        var found = service.findById(id).get();
        assertThat(found.status()).isEqualTo("CONFIRMED");
        assertThat(found.categoryId()).isEqualTo("W02");
    }

    @Test
    void cannotTransitionNonReviewTransaction() {
        String id = insertReviewTx();
        service.approve(id);
        assertThatThrownBy(() -> service.approve(id)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void reviewQueueListsNeedsReview() {
        String id = insertReviewTx();
        assertThat(service.reviewQueue()).extracting(r -> r.id()).contains(id);
    }

    @Test
    void createPersistsConfirmedTransaction() {
        var req = new CreateTransactionRequest(new BigDecimal("1200.50"), "EXPENSE",
            "TEST SHOP", "W02", "P01", "A01", "test note");
        var created = service.create(req);

        assertThat(created.status()).isEqualTo("CONFIRMED");
        assertThat(created.amount()).isEqualByComparingTo(new BigDecimal("1200.50"));
        assertThat(service.findById(created.id())).isPresent();
    }

    @Test
    void createRejectsUnknownReferences() {
        var badCat = new CreateTransactionRequest(new BigDecimal("10"), "EXPENSE",
            null, "NOPE", null, null, null);
        assertThatThrownBy(() -> service.create(badCat)).isInstanceOf(IllegalArgumentException.class);

        var badPerson = new CreateTransactionRequest(new BigDecimal("10"), "EXPENSE",
            null, null, "NOPE", null, null);
        assertThatThrownBy(() -> service.create(badPerson)).isInstanceOf(IllegalArgumentException.class);

        var badAccount = new CreateTransactionRequest(new BigDecimal("10"), "EXPENSE",
            null, null, null, "NOPE", null);
        assertThatThrownBy(() -> service.create(badAccount)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void createRejectsNonPositiveAmount() {
        var zero = new CreateTransactionRequest(BigDecimal.ZERO, "EXPENSE",
            null, null, null, null, null);
        assertThatThrownBy(() -> service.create(zero)).isInstanceOf(IllegalArgumentException.class);
    }
}
