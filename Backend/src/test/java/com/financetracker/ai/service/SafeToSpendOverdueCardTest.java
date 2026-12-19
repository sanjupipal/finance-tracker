package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.BillRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import com.financetracker.ai.test.support.OwnedDataTestSupport;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

/** A missed card due date must keep reducing Safe-to-Spend instead of rolling into next month. */
class SafeToSpendOverdueCardTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 3, 18);

    @BeforeEach
    void authenticate() {
        OwnedDataTestSupport.runAs("card-owner", "USER");
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private static DashboardService.SafeToSpendResult compute(LocalDate today, Integer billingDay, int dueDay) {
        AccountRepository accounts = mock(AccountRepository.class);
        CreditCardRepository cards = mock(CreditCardRepository.class);
        Account bank = new Account("A1", "Savings", "Bank", "BANK", null);
        bank.setCurrentBalance(new BigDecimal("50000.00"));
        when(accounts.findByOwnerUserId(anyString())).thenReturn(List.of(bank));
        CreditCard card = new CreditCard("C1", "Regalia", "HDFC", "User", "VISA", "4092",
                null, BigDecimal.ZERO, billingDay, "ACTIVE", null);
        card.setStatementBalance(new BigDecimal("18400.00"));
        card.setDueDay(dueDay);
        when(cards.findByOwnerUserId(anyString())).thenReturn(List.of(card));
        return new SafeToSpendCalculator(mock(FinanceEngine.class), accounts, mock(BillRepository.class),
                cards, mock(PersonRepository.class), null).compute(15, "2026-03", null, today);
    }

    private static void assertDeducted(DashboardService.SafeToSpendResult result) {
        assertThat(result.unpaidCardDues()).isEqualByComparingTo("18400.00");
        assertThat(result.safeToSpend()).isEqualByComparingTo("31600.00");
    }

    @Test
    void missedDueDateIsStillDeducted() {
        DashboardService.SafeToSpendResult result = compute(TODAY, null, 15);

        assertDeducted(result);
        assertThat(result.overdue()).isTrue();
        assertThat(result.overdueAmount()).isEqualByComparingTo("18400.00");
        assertThat(result.overdueItems()).singleElement().satisfies(item -> {
            assertThat(item.kind()).isEqualTo("CARD");
            assertThat(item.id()).isEqualTo("C1");
            assertThat(item.dueDate()).isEqualTo(LocalDate.of(2026, 3, 15));
        });
    }

    @Test
    void upcomingDueDateIsDeductedButNotFlagged() {
        DashboardService.SafeToSpendResult result = compute(TODAY, null, 25);

        assertDeducted(result);
        assertThat(result.overdue()).isFalse();
        assertThat(result.overdueItems()).isEmpty();
    }

    @Test
    void missedDueDateOfTheStatementBilledLastMonthIsStillDeducted() {
        assertDeducted(compute(TODAY, 25, 15));
        assertDeducted(compute(LocalDate.of(2026, 4, 2), 5, 25));
    }

    @Test
    void undatedStatementStaysDeductedAfterTheMonthTurns() {
        DashboardService.SafeToSpendResult result = compute(LocalDate.of(2026, 4, 2), null, 25);

        assertDeducted(result);
        assertThat(result.overdue()).isFalse();
    }

    @Test
    void statementBilledAfterTheDueDayIsNotYetDue() {
        DashboardService.SafeToSpendResult result = compute(TODAY, 16, 10);

        assertThat(result.unpaidCardDues()).isEqualByComparingTo("0.00");
        assertThat(result.safeToSpend()).isEqualByComparingTo("50000.00");
    }
}
