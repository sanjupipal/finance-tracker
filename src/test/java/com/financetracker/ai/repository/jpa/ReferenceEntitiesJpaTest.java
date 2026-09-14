package com.financetracker.ai.repository.jpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.entity.Goal;
import com.financetracker.ai.domain.entity.ImportBatch;
import com.financetracker.ai.domain.entity.Investment;
import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.domain.entity.RawMessage;
import java.math.BigDecimal;
import java.time.LocalDate;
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
class ReferenceEntitiesJpaTest {

    @Autowired private GoalRepository goals;
    @Autowired private InvestmentRepository investments;
    @Autowired private MerchantRuleRepository rules;
    @Autowired private RawMessageRepository rawMessages;
    @Autowired private ImportBatchRepository batches;
    @Autowired private TestEntityManager em;

    private String uid(String prefix) {
        return prefix + UUID.randomUUID().toString().substring(0, 8);
    }

    @Test
    void goalRoundTrip() {
        var goal = new Goal(uid("T-G-"), "Test Goal", new BigDecimal("100000.00"));
        goal.setMonthlyContribution(new BigDecimal("5000.00"));
        goals.saveAndFlush(goal);

        var found = goals.findById(goal.getId());
        assertThat(found).isPresent();
        assertThat(found.get().getCurrentAmount()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(goals.findByStatus("ACTIVE")).extracting(Goal::getId).contains("G01", goal.getId());
    }

    @Test
    void investmentNavigatesToPerson() {
        var inv = new Investment(uid("T-I-"), "Test SIP", "SIP",
            new BigDecimal("4000.00"), LocalDate.now(), "P02");
        investments.saveAndFlush(inv);
        em.clear();

        var found = investments.findById(inv.getId());
        assertThat(found).isPresent();
        assertThat(found.get().getPerson().getName()).isEqualTo("Person 2");
        assertThat(investments.findByType("SIP")).isNotEmpty();
    }

    @Test
    void merchantRuleNavigatesToCategory() {
        var rule = new MerchantRule(uid("T-R-"), "ZOMATO", "ZOMATO", "W01");
        rules.saveAndFlush(rule);
        em.clear();

        var found = rules.findById(rule.getId());
        assertThat(found).isPresent();
        assertThat(found.get().getCategory().getName()).isEqualTo("Dining");
        assertThat(rules.findAllByOrderByPatternAsc()).isNotEmpty();
    }

    @Test
    void rawMessageHashLookup() {
        var msg = new RawMessage(uid("T-M-"), "SMS_IMPORT", "hash-" + UUID.randomUUID(),
            "Paid Rs.100 to TEST", "SAVED");
        msg.setClassification("EXPENSE");
        rawMessages.saveAndFlush(msg);

        assertThat(rawMessages.findByMessageHash(msg.getMessageHash())).isPresent();
    }

    @Test
    void importBatchRoundTrip() {
        var batch = new ImportBatch(uid("T-B-"), "SMS_IMPORT", 6, "RUNNING");
        batches.saveAndFlush(batch);
        batch.setStatus("COMPLETED");
        batch.setProcessedMessages(6);
        batches.saveAndFlush(batch);

        assertThat(batches.findById(batch.getId()).get().getStatus()).isEqualTo("COMPLETED");
    }
}
