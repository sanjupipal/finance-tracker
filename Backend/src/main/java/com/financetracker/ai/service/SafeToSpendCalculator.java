package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.Bill;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.BillRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class SafeToSpendCalculator {

    private final FinanceEngine engine;
    private final AccountRepository accounts;
    private final BillRepository bills;
    private final CreditCardRepository creditCards;
    private final PersonRepository persons;
    private final BudgetService budgetService;

    public SafeToSpendCalculator(
            FinanceEngine engine,
            AccountRepository accounts,
            BillRepository bills,
            CreditCardRepository creditCards,
            PersonRepository persons,
            BudgetService budgetService) {
        this.engine = engine;
        this.accounts = accounts;
        this.bills = bills;
        this.creditCards = creditCards;
        this.persons = persons;
        this.budgetService = budgetService;
    }

    public DashboardService.SafeToSpendResult compute(
            int windowDays, String yearMonth, String personId) {
        int days = Math.max(1, Math.min(windowDays, 60));
        LocalDate today = LocalDate.now();
        LocalDate cutoff = today.plusDays(days);

        BigDecimal liquidCash = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        int trackedLiquid = 0;
        List<String> untracked = new ArrayList<>();
        if (accounts != null) {
            for (Account a : accounts.findByOwnerUserId(CurrentUser.requireUserId())) {
                if (!AccountService.isLiquidAccount(a)) continue;
                if (personId != null && !personId.isBlank() && !"ALL".equalsIgnoreCase(personId)) {
                    if ("SHARED".equalsIgnoreCase(personId) && a.getPersonId() != null) continue;
                    if (!"SHARED".equalsIgnoreCase(personId) && !personId.equals(a.getPersonId())) continue;
                }
                if (a.getCurrentBalance() != null) {
                    liquidCash = liquidCash.add(a.getCurrentBalance());
                    trackedLiquid++;
                } else {
                    untracked.add(a.getName());
                }
            }
        }

        BigDecimal unpaidBills = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        List<String> billAccountIds = new ArrayList<>();
        if (bills != null) {
            for (Bill b : bills.findByOwnerUserIdOrderByNextDueDateAsc(CurrentUser.requireUserId())) {
                if ("PAID".equals(b.getStatus()) || "SKIPPED".equals(b.getStatus())
                        || "PAUSED".equals(b.getStatus())) {
                    continue;
                }
                if (!b.getNextDueDate().isAfter(cutoff)) {
                    unpaidBills = unpaidBills.add(b.getAmount());
                    if (b.getAccountId() != null) billAccountIds.add(b.getAccountId());
                }
            }
        }

        BigDecimal unpaidCardDues = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (creditCards != null) {
            Map<String, Account> accountById = new HashMap<>();
            if (accounts != null) {
                for (Account a : accounts.findByOwnerUserId(CurrentUser.requireUserId())) {
                    if (a.getId() != null) accountById.put(a.getId(), a);
                }
            }
            List<Person> allPersons = persons != null ? persons.findAll() : List.of();
            for (CreditCard cc : creditCards.findByOwnerUserId(CurrentUser.requireUserId())) {
                if (!"ACTIVE".equalsIgnoreCase(cc.getStatus())) continue;
                if (cc.getAccountId() != null && billAccountIds.contains(cc.getAccountId())) continue;
                if (!NetWorthService.matchesCardOwner(cc, accountById, allPersons, personId)) continue;
                BigDecimal due = cc.getStatementBalance() != null
                        && cc.getStatementBalance().compareTo(BigDecimal.ZERO) > 0
                        ? cc.getStatementBalance()
                        : (cc.getMinDue() != null ? cc.getMinDue() : BigDecimal.ZERO);
                if (due.compareTo(BigDecimal.ZERO) > 0 && cc.getDueDay() != null) {
                    LocalDate nextDue = resolveNextDue(today, cc.getDueDay());
                    if (!nextDue.isAfter(cutoff)) {
                        unpaidCardDues = unpaidCardDues.add(due);
                    }
                }
            }
        }

        String ym = yearMonth != null && !yearMonth.isBlank() ? yearMonth : YearMonth.from(today).toString();
        BigDecimal budgetHeadroom = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (budgetService != null) {
            budgetHeadroom = budgetService.getBudgets(ym).stream()
                    .map(b -> b.remaining().max(BigDecimal.ZERO))
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal obligations = unpaidBills.add(unpaidCardDues).setScale(2, RoundingMode.HALF_UP);
        boolean partial = trackedLiquid > 0 && !untracked.isEmpty();

        if (trackedLiquid > 0) {
            BigDecimal safe = liquidCash.subtract(obligations).setScale(2, RoundingMode.HALF_UP);
            return new DashboardService.SafeToSpendResult(
                    "BALANCE_BACKED", safe, liquidCash, unpaidBills, unpaidCardDues,
                    budgetHeadroom, safe.compareTo(BigDecimal.ZERO) < 0, partial, untracked, days,
                    "Liquid balances (₹" + liquidCash + ") minus unpaid obligations in next "
                            + days + " days (₹" + obligations + ").");
        }

        Map<String, BigDecimal> summary = engine.periodSummary(PeriodRange.forYearMonth(ym), personId);
        BigDecimal mtdIncome = summary.getOrDefault("income", BigDecimal.ZERO);
        BigDecimal mtdExpense = summary.getOrDefault("expense", BigDecimal.ZERO);
        BigDecimal configuredIncome = BigDecimal.ZERO;
        if (persons != null) {
            configuredIncome = persons.findByOwnerUserId(CurrentUser.requireUserId()).stream()
                    .filter(Person::isActive)
                    .filter(p -> personId == null || personId.isBlank() || "ALL".equalsIgnoreCase(personId)
                            || personId.equals(p.getId()))
                    .map(Person::getMonthlyIncome)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
        }
        BigDecimal effectiveIncome = mtdIncome.max(configuredIncome).setScale(2, RoundingMode.HALF_UP);
        if (effectiveIncome.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal safe = effectiveIncome.subtract(mtdExpense).subtract(obligations)
                    .setScale(2, RoundingMode.HALF_UP);
            return new DashboardService.SafeToSpendResult(
                    "CASHFLOW_ESTIMATE", safe, null, unpaidBills, unpaidCardDues,
                    budgetHeadroom, safe.compareTo(BigDecimal.ZERO) < 0, false, untracked, days,
                    "Estimated from effective income (₹" + effectiveIncome + ") minus expenses (₹"
                            + mtdExpense + ") and obligations (₹" + obligations
                            + "). Enter account balances for exact cash accuracy.");
        }

        return new DashboardService.SafeToSpendResult(
                "UNCONFIGURED", null, null, unpaidBills, unpaidCardDues,
                budgetHeadroom, false, false, untracked, days,
                "Add a liquid account balance or monthly income to compute Safe-to-Spend.");
    }

    private static LocalDate resolveNextDue(LocalDate today, int dueDay) {
        int clampedThis = Math.min(dueDay, today.lengthOfMonth());
        LocalDate candidate = today.withDayOfMonth(clampedThis);
        if (candidate.isBefore(today)) {
            LocalDate nextMonth = today.plusMonths(1);
            candidate = nextMonth.withDayOfMonth(Math.min(dueDay, nextMonth.lengthOfMonth()));
        }
        return candidate;
    }
}
