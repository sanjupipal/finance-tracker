package com.financetracker.ai.engine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.Bill;
import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.BillRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import com.financetracker.ai.service.SafeToSpendCalculator;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

class FinanceEngineAndSafeToSpendTest {

    @Test
    void periodRangeResolvesIndianFyQuarterAndCustomBounds() {
        PeriodRange fyJan = PeriodRange.forIndianFy(LocalDate.of(2026, 2, 15));
        assertThat(fyJan.label()).isEqualTo("FY 2025-26");
        assertThat(fyJan.sqlStart()).isEqualTo("2025-04-01 00:00:00");
        assertThat(fyJan.sqlEndExclusive()).isEqualTo("2026-04-01 00:00:00");

        PeriodRange fyMay = PeriodRange.forIndianFy(LocalDate.of(2026, 5, 1));
        assertThat(fyMay.label()).isEqualTo("FY 2026-27");
        assertThat(fyMay.sqlStart()).isEqualTo("2026-04-01 00:00:00");

        PeriodRange q1 = PeriodRange.resolve("QUARTER", "Q1 FY2026-27", null, null);
        assertThat(q1.sqlStart()).isEqualTo("2026-04-01 00:00:00");
        assertThat(q1.sqlEndExclusive()).isEqualTo("2026-07-01 00:00:00");

        assertThatThrownBy(() -> PeriodRange.resolve("CUSTOM", null, "2026-05-10", "2026-05-01"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void financeEngineExcludesTransfersSplitsNoDoubleCountAndNetsSamePeriodRefund() {
        SingleConnectionDataSource ds = new SingleConnectionDataSource("jdbc:sqlite::memory:", true);
        JdbcTemplate jdbc = new JdbcTemplate(ds);

        jdbc.execute("CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT)");
        jdbc.execute("""
            CREATE TABLE transactions (
              id TEXT PRIMARY KEY, tx_date TEXT, amount DECIMAL(15,2), type TEXT,
              category_id TEXT, person_id TEXT, status TEXT, linked_transaction_id TEXT,
              is_split INTEGER DEFAULT 0
            )""");
        jdbc.execute("""
            CREATE TABLE transaction_splits (
              id TEXT PRIMARY KEY, transaction_id TEXT, category_id TEXT, amount DECIMAL(15,2)
            )""");
        jdbc.execute("INSERT INTO categories VALUES ('N01','Groceries'),('W02','Shopping')");
        jdbc.execute("""
            INSERT INTO transactions VALUES
              ('T1','2026-08-05 10:00:00',50000.00,'INCOME',NULL,'P1','CONFIRMED',NULL,0),
              ('T2','2026-08-06 12:00:00',3000.00,'EXPENSE','N01','P1','CONFIRMED',NULL,1),
              ('T3','2026-08-07 15:00:00',20000.00,'TRANSFER',NULL,'P1','CONFIRMED',NULL,0),
              ('T4','2026-08-08 16:00:00',10000.00,'INVESTMENT',NULL,'P1','CONFIRMED',NULL,0),
              ('T5','2026-08-09 18:00:00',1200.00,'EXPENSE','W02','P1','CONFIRMED',NULL,0),
              ('T6','2026-08-10 11:00:00',200.00,'REFUND','W02','P1','CONFIRMED','T5',0),
              ('T7','2026-08-11 09:00:00',9999.00,'EXPENSE','N01','P1','REVIEW',NULL,0)""");
        jdbc.execute("""
            INSERT INTO transaction_splits VALUES
              ('S1','T2','N01',2000.00),
              ('S2','T2','W02',1000.00)""");

        FinanceEngine engine = new FinanceEngine(jdbc);
        Map<String, BigDecimal> summary = engine.periodSummary(PeriodRange.forYearMonth("2026-08"), "P1");

        assertThat(summary.get("income")).isEqualByComparingTo("50000.00");
        assertThat(summary.get("grossExpense")).isEqualByComparingTo("4200.00");
        assertThat(summary.get("samePeriodRefunds")).isEqualByComparingTo("200.00");
        assertThat(summary.get("expense")).isEqualByComparingTo("4000.00");
        assertThat(summary.get("transfers")).isEqualByComparingTo("20000.00");
        assertThat(summary.get("investments")).isEqualByComparingTo("10000.00");

        List<Map<String, Object>> breakdown = engine.categoryBreakdown(PeriodRange.forYearMonth("2026-08"), "P1");
        BigDecimal splitSum = breakdown.stream()
                .map(r -> new BigDecimal(r.get("total").toString()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(splitSum).isEqualByComparingTo("4200.00");
    }

    @Test
    void safeToSpendHandlesAllThreeModesWithoutClampingNegativeDeficit() {
        FinanceEngine engine = mock(FinanceEngine.class);
        AccountRepository accounts = mock(AccountRepository.class);
        BillRepository bills = mock(BillRepository.class);
        CreditCardRepository cards = mock(CreditCardRepository.class);
        PersonRepository persons = mock(PersonRepository.class);

        Account bank = new Account("A1", "HDFC Savings", "HDFC", "BANK", "P1");
        bank.setCurrentBalance(new BigDecimal("12000.00"));
        when(accounts.findAll()).thenReturn(List.of(bank));

        Bill elec = new Bill("B1", "Electricity", new BigDecimal("15000.00"), "MONTHLY",
                LocalDate.now().plusDays(3));
        elec.setStatus("UPCOMING");
        when(bills.findAllByOrderByNextDueDateAsc()).thenReturn(List.of(elec));
        when(cards.findAll()).thenReturn(List.of());

        SafeToSpendCalculator calc = new SafeToSpendCalculator(engine, accounts, bills, cards, persons, null);
        var balanceBacked = calc.compute(15, "2026-08", "P1");
        assertThat(balanceBacked.mode()).isEqualTo("BALANCE_BACKED");
        assertThat(balanceBacked.safeToSpend()).isEqualByComparingTo("-3000.00");
        assertThat(balanceBacked.deficit()).isTrue();

        when(accounts.findAll()).thenReturn(List.of());
        when(bills.findAllByOrderByNextDueDateAsc()).thenReturn(List.of());
        Person p1 = new Person("P1", "Primary", new BigDecimal("80000.00"), "INR");
        when(persons.findAll()).thenReturn(List.of(p1));
        when(engine.periodSummary(PeriodRange.forYearMonth("2026-08"), "P1"))
                .thenReturn(Map.of("income", BigDecimal.ZERO, "expense", new BigDecimal("25000.00")));
        var cashflow = calc.compute(15, "2026-08", "P1");
        assertThat(cashflow.mode()).isEqualTo("CASHFLOW_ESTIMATE");
        assertThat(cashflow.safeToSpend()).isEqualByComparingTo("55000.00");

        when(persons.findAll()).thenReturn(List.of());
        var unconfigured = calc.compute(15, "2026-08", "P1");
        assertThat(unconfigured.mode()).isEqualTo("UNCONFIGURED");
        assertThat(unconfigured.safeToSpend()).isNull();
    }
}
