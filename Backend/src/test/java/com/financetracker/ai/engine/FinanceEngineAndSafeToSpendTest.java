package com.financetracker.ai.engine;

import com.financetracker.ai.test.support.OwnedDataTestSupport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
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


class FinanceEngineAndSafeToSpendTest extends OwnedDataTestSupport {

    @Test
    void periodRangeResolvesIndianFyQuarterAndCustomBounds() {
        PeriodRange fyJan = PeriodRange.forIndianFy(LocalDate.of(2026, 2, 15));
        assertThat(fyJan.label()).isEqualTo("FY 2025-26");
        assertThat(fyJan.sqlStart().toString()).isEqualTo("2025-04-01 00:00:00.0");
        assertThat(fyJan.sqlEndExclusive().toString()).isEqualTo("2026-04-01 00:00:00.0");

        PeriodRange fyMay = PeriodRange.forIndianFy(LocalDate.of(2026, 5, 1));
        assertThat(fyMay.label()).isEqualTo("FY 2026-27");
        assertThat(fyMay.sqlStart().toString()).isEqualTo("2026-04-01 00:00:00.0");

        PeriodRange q1 = PeriodRange.resolve("QUARTER", "Q1 FY2026-27", null, null);
        assertThat(q1.sqlStart().toString()).isEqualTo("2026-04-01 00:00:00.0");
        assertThat(q1.sqlEndExclusive().toString()).isEqualTo("2026-07-01 00:00:00.0");

        assertThatThrownBy(() -> PeriodRange.resolve("CUSTOM", null, "2026-05-10", "2026-05-01"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void financeEngineExcludesTransfersSplitsNoDoubleCountAndNetsSamePeriodRefund() {
        JdbcTemplate jdbc = jdbcTemplate();

        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS categories (
              id TEXT PRIMARY KEY,
              name TEXT,
              group_type TEXT
            )""");
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS transactions (
              id TEXT PRIMARY KEY,
              tx_date TIMESTAMP,
              amount DECIMAL(15,2),
              currency TEXT DEFAULT 'INR',
              type TEXT,
              category_id TEXT,
              person_id TEXT,
              source TEXT DEFAULT 'MANUAL',
              confidence DECIMAL(5,4) DEFAULT 1.0,
              status TEXT,
              linked_transaction_id TEXT,
              is_split BOOLEAN DEFAULT FALSE
            )""");
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS transaction_splits (
              id TEXT PRIMARY KEY,
              transaction_id TEXT,
              category_id TEXT,
              amount DECIMAL(15,2)
            )""");
        jdbc.execute("""
            INSERT INTO categories (id, name, group_type) VALUES
              ('N01','Groceries','NEEDS'), ('W02','Shopping','WANTS')
            ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, group_type = EXCLUDED.group_type
            """);
        jdbc.execute("DELETE FROM transaction_splits WHERE transaction_id LIKE 'T%'");
        jdbc.execute("DELETE FROM transactions WHERE id LIKE 'T%'");
        jdbc.execute("""
            INSERT INTO transactions
              (id, tx_date, amount, currency, type, category_id, person_id, source,
               confidence, status, linked_transaction_id, is_split)
            VALUES
              ('T1','2026-08-05 10:00:00',50000.00,'INR','INCOME',NULL,'P01','MANUAL',1.0,'CONFIRMED',NULL,FALSE),
              ('T2','2026-08-06 12:00:00',3000.00,'INR','EXPENSE','N01','P01','MANUAL',1.0,'CONFIRMED',NULL,TRUE),
              ('T3','2026-08-07 15:00:00',20000.00,'INR','TRANSFER',NULL,'P01','MANUAL',1.0,'CONFIRMED',NULL,FALSE),
              ('T4','2026-08-08 16:00:00',10000.00,'INR','INVESTMENT',NULL,'P01','MANUAL',1.0,'CONFIRMED',NULL,FALSE),
              ('T5','2026-08-09 18:00:00',1200.00,'INR','EXPENSE','W02','P01','MANUAL',1.0,'CONFIRMED',NULL,FALSE),
              ('T6','2026-08-10 11:00:00',200.00,'INR','REFUND','W02','P01','MANUAL',1.0,'CONFIRMED','T5',FALSE),
              ('T7','2026-08-11 09:00:00',9999.00,'INR','EXPENSE','N01','P01','MANUAL',1.0,'REVIEW',NULL,FALSE)""");
        claimUnownedRows();
        jdbc.execute("""
            INSERT INTO transaction_splits VALUES
              ('S1','T2','N01',2000.00),
              ('S2','T2','W02',1000.00)""");

        FinanceEngine engine = new FinanceEngine(jdbc);
        Map<String, BigDecimal> summary = engine.periodSummary(PeriodRange.forYearMonth("2026-08"), "P01");

        assertThat(summary.get("income")).isEqualByComparingTo("50000.00");
        assertThat(summary.get("grossExpense")).isEqualByComparingTo("4200.00");
        assertThat(summary.get("samePeriodRefunds")).isEqualByComparingTo("200.00");
        assertThat(summary.get("expense")).isEqualByComparingTo("4000.00");
        assertThat(summary.get("transfers")).isEqualByComparingTo("20000.00");
        assertThat(summary.get("investments")).isEqualByComparingTo("10000.00");

        List<Map<String, Object>> breakdown = engine.categoryBreakdown(PeriodRange.forYearMonth("2026-08"), "P01");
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
        when(accounts.findByOwnerUserId(anyString())).thenReturn(List.of(bank));

        Bill elec = new Bill("B1", "Electricity", new BigDecimal("15000.00"), "MONTHLY",
                LocalDate.now().plusDays(3));
        elec.setStatus("UPCOMING");
        when(bills.findByOwnerUserIdOrderByNextDueDateAsc(anyString())).thenReturn(List.of(elec));
        when(cards.findByOwnerUserId(anyString())).thenReturn(List.of());

        SafeToSpendCalculator calc = new SafeToSpendCalculator(engine, accounts, bills, cards, persons, null);
        var balanceBacked = calc.compute(15, "2026-08", "P1");
        assertThat(balanceBacked.mode()).isEqualTo("BALANCE_BACKED");
        assertThat(balanceBacked.safeToSpend()).isEqualByComparingTo("-3000.00");
        assertThat(balanceBacked.deficit()).isTrue();

        when(accounts.findByOwnerUserId(anyString())).thenReturn(List.of());
        when(bills.findByOwnerUserIdOrderByNextDueDateAsc(anyString())).thenReturn(List.of());
        Person p1 = new Person("P1", "Primary", new BigDecimal("80000.00"), "INR");
        when(persons.findByOwnerUserId(anyString())).thenReturn(List.of(p1));
        when(engine.periodSummary(PeriodRange.forYearMonth("2026-08"), "P1"))
                .thenReturn(Map.of("income", BigDecimal.ZERO, "expense", new BigDecimal("25000.00")));
        var cashflow = calc.compute(15, "2026-08", "P1");
        assertThat(cashflow.mode()).isEqualTo("CASHFLOW_ESTIMATE");
        assertThat(cashflow.safeToSpend()).isEqualByComparingTo("55000.00");

        when(persons.findByOwnerUserId(anyString())).thenReturn(List.of());
        var unconfigured = calc.compute(15, "2026-08", "P1");
        assertThat(unconfigured.mode()).isEqualTo("UNCONFIGURED");
        assertThat(unconfigured.safeToSpend()).isNull();
    }
}
