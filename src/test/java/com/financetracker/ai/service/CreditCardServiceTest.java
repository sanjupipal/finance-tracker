package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.entity.CreditCard;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC"
})
class CreditCardServiceTest {

    @Autowired private CreditCardService creditCardService;

    @Test
    void crudWorkflowForCreditCards() {
        CreditCard card = new CreditCard(
            null, "Regalia Gold", "HDFC Bank", "P01", "VISA", "4092", "12/28",
            new BigDecimal("2500.00"), 15, "ACTIVE", "{\"DINING\": 0.05}"
        );
        CreditCard created = creditCardService.createCard(card);
        assertThat(created.getId()).isNotNull();
        assertThat(created.getCardName()).isEqualTo("Regalia Gold");

        List<CreditCard> cards = creditCardService.getAllCards();
        assertThat(cards).isNotEmpty();

        created.setCardName("Regalia Gold Updated");
        var updatedOpt = creditCardService.updateCard(created.getId(), created);
        assertThat(updatedOpt).isPresent();
        assertThat(updatedOpt.get().getCardName()).isEqualTo("Regalia Gold Updated");

        boolean deleted = creditCardService.deleteCard(created.getId());
        assertThat(deleted).isTrue();
    }
}
