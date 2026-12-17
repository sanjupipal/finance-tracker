package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.Investment;
import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.InvestmentRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Computes deterministic Net Worth from recorded account balances, investment cost-basis
 * contributions, and credit card/loan liabilities without double-counting linked accounts
 * and without fabricating market returns.
 */
@Service
public class NetWorthService {

    private static final Set<String> ASSET_TYPES = Set.of(
            "BANK", "SAVINGS", "CURRENT", "DEBIT_CARD", "UPI", "WALLET", "CASH", "INVESTMENT");

    private final AccountRepository accounts;
    private final InvestmentRepository investments;
    private final CreditCardRepository creditCards;
    private PersonRepository persons;

    public NetWorthService(AccountRepository accounts, InvestmentRepository investments,
            CreditCardRepository creditCards) {
        this.accounts = accounts;
        this.investments = investments;
        this.creditCards = creditCards;
    }

    @Autowired(required = false)
    void setPersonRepository(PersonRepository persons) {
        this.persons = persons;
    }

    public record NetWorthSummary(
            BigDecimal liquidAssets,
            BigDecimal investedPrincipal,
            BigDecimal totalAssets,
            BigDecimal cardLiabilities,
            BigDecimal loanLiabilities,
            BigDecimal totalLiabilities,
            BigDecimal netWorth,
            int trackedAccountsCount,
            List<String> untrackedAccountNames,
            String valuationNote
    ) {}

    @Transactional(readOnly = true)
    public NetWorthSummary compute(String personId) {
        BigDecimal liquid = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal loanLiab = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        int tracked = 0;
        List<String> untracked = new ArrayList<>();
        Set<String> linkedCardAccountIds = new HashSet<>();

        List<Account> allAccounts = accounts.findByOwnerUserId(CurrentUser.requireUserId());
        Map<String, Account> accountById = new HashMap<>();
        for (Account a : allAccounts) {
            if (a.getId() != null) accountById.put(a.getId(), a);
        }
        List<Person> allPersons = persons != null ? persons.findByOwnerUserId(CurrentUser.requireUserId()) : List.of();

        List<CreditCard> activeCards = creditCards.findByOwnerUserIdAndStatus(CurrentUser.requireUserId(), "ACTIVE");
        BigDecimal cardLiab = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        for (CreditCard cc : activeCards) {
            if (!matchesCardOwner(cc, accountById, allPersons, personId)) continue;
            if (cc.getAccountId() != null) linkedCardAccountIds.add(cc.getAccountId());
            if (cc.getStatementBalance() != null && cc.getStatementBalance().compareTo(BigDecimal.ZERO) > 0) {
                cardLiab = cardLiab.add(cc.getStatementBalance());
            }
        }

        for (Account a : allAccounts) {
            if (!a.isActive() || !a.isIncludeInNetWorth() || !matchesPerson(a.getPersonId(), personId)) continue;
            String type = a.getAccountType() != null ? a.getAccountType().toUpperCase(Locale.ROOT) : "BANK";
            if ("LOAN".equals(type)) {
                if (a.getCurrentBalance() != null) {
                    loanLiab = loanLiab.add(a.getCurrentBalance().abs());
                    tracked++;
                } else {
                    untracked.add(a.getName());
                }
                continue;
            }
            if ("CREDIT_CARD".equals(type)) {
                if (!linkedCardAccountIds.contains(a.getId()) && a.getCurrentBalance() != null) {
                    cardLiab = cardLiab.add(a.getCurrentBalance().abs());
                    tracked++;
                }
                continue;
            }
            if (ASSET_TYPES.contains(type)) {
                if (a.getCurrentBalance() != null) {
                    liquid = liquid.add(a.getCurrentBalance());
                    tracked++;
                } else {
                    untracked.add(a.getName());
                }
            }
        }

        BigDecimal invested = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        for (Investment inv : investments.findByOwnerUserId(CurrentUser.requireUserId())) {
            if (!matchesPerson(inv.getPersonId(), personId)) continue;
            if (inv.getContributionAmount() != null) {
                invested = invested.add(inv.getContributionAmount());
            }
        }

        liquid = liquid.setScale(2, RoundingMode.HALF_UP);
        invested = invested.setScale(2, RoundingMode.HALF_UP);
        cardLiab = cardLiab.setScale(2, RoundingMode.HALF_UP);
        loanLiab = loanLiab.setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalAssets = liquid.add(invested).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalLiab = cardLiab.add(loanLiab).setScale(2, RoundingMode.HALF_UP);
        BigDecimal netWorth = totalAssets.subtract(totalLiab).setScale(2, RoundingMode.HALF_UP);

        return new NetWorthSummary(
                liquid, invested, totalAssets, cardLiab, loanLiab, totalLiab, netWorth,
                tracked, untracked,
                "Investments reflect recorded cost-basis contributions; market returns are not estimated.");
    }

    private static boolean matchesPerson(String entityPersonId, String filterPersonId) {
        if (filterPersonId == null || filterPersonId.isBlank() || "ALL".equalsIgnoreCase(filterPersonId)) {
            return true;
        }
        if ("SHARED".equalsIgnoreCase(filterPersonId)) {
            return entityPersonId == null;
        }
        return filterPersonId.equals(entityPersonId);
    }

    static boolean matchesCardOwner(
            CreditCard cc, Map<String, Account> accountById,
            List<Person> allPersons, String filterPersonId) {
        if (filterPersonId == null || filterPersonId.isBlank()
                || "ALL".equalsIgnoreCase(filterPersonId)) {
            return true;
        }
        String linkedPersonId = null;
        if (cc.getAccountId() != null && accountById != null) {
            Account acc = accountById.get(cc.getAccountId());
            if (acc != null) linkedPersonId = acc.getPersonId();
        }
        String holder = cc.getHolderName() != null ? cc.getHolderName().trim() : "";
        boolean isSharedHolder = holder.isEmpty()
                || "Household".equalsIgnoreCase(holder)
                || "SHARED".equalsIgnoreCase(holder);
        if ("SHARED".equalsIgnoreCase(filterPersonId)) {
            return linkedPersonId == null && isSharedHolder;
        }
        if (filterPersonId.equals(linkedPersonId) || filterPersonId.equalsIgnoreCase(holder)) {
            return true;
        }
        if (allPersons != null && !holder.isEmpty()) {
            for (Person p : allPersons) {
                if (filterPersonId.equals(p.getId()) && p.getName() != null
                        && p.getName().trim().equalsIgnoreCase(holder)) {
                    return true;
                }
            }
        }
        return false;
    }
}
