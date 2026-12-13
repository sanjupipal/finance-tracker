package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.AccountRepository;
import jakarta.validation.constraints.DecimalMin;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class AccountService {

    private static final Set<String> LIQUID_TYPES = Set.of(
            "BANK", "SAVINGS", "CURRENT", "DEBIT_CARD", "UPI", "WALLET", "CASH");

    private final AccountRepository accounts;
    private final JdbcTemplate jdbc;

    public AccountService(AccountRepository accounts, JdbcTemplate jdbc) {
        this.accounts = accounts;
        this.jdbc = jdbc;
    }

    public record AccountOverview(
            String id,
            String name,
            String institution,
            String accountType,
            String personId,
            BigDecimal currentBalance,
            BigDecimal creditLimit,
            boolean includeInSafeToSpend,
            BigDecimal periodSpend,
            BigDecimal periodIncome,
            long transactionCount
    ) {}

    public record UpdateBalanceRequest(
            BigDecimal currentBalance,
            @DecimalMin(value = "0.00", message = "Credit limit cannot be negative")
            BigDecimal creditLimit,
            Boolean includeInSafeToSpend
    ) {}

    @Transactional
    public AccountOverview updateBalance(String accountId, UpdateBalanceRequest req) {
        Account account = accounts.findById(accountId)
                .orElseThrow(() -> new ResourceNotFoundException("Account not found: " + accountId));
        if (req.currentBalance() != null) {
            account.setCurrentBalance(req.currentBalance().setScale(2, RoundingMode.HALF_UP));
        }
        if (req.creditLimit() != null) {
            if (req.creditLimit().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Credit limit cannot be negative");
            }
            account.setCreditLimit(req.creditLimit().setScale(2, RoundingMode.HALF_UP));
        }
        if (req.includeInSafeToSpend() != null) {
            account.setIncludeInSafeToSpend(req.includeInSafeToSpend());
        }
        accounts.save(account);
        return toOverview(account, PeriodRange.resolve("MONTH", null, null, null));
    }

    @Transactional(readOnly = true)
    public List<AccountOverview> overview(PeriodRange range, String personId) {
        List<Account> all = accounts.findAll();
        List<AccountOverview> out = new ArrayList<>();
        for (Account a : all) {
            if (!a.isActive()) continue;
            if (personId != null && !personId.isBlank() && !"ALL".equalsIgnoreCase(personId)) {
                if ("SHARED".equalsIgnoreCase(personId) && a.getPersonId() != null) continue;
                if (!"SHARED".equalsIgnoreCase(personId) && !personId.equals(a.getPersonId())) continue;
            }
            out.add(toOverview(a, range));
        }
        return out;
    }

    public static boolean isLiquidAccount(Account account) {
        return account.isActive()
                && account.isIncludeInSafeToSpend()
                && account.getAccountType() != null
                && LIQUID_TYPES.contains(account.getAccountType().toUpperCase());
    }

    private AccountOverview toOverview(Account a, PeriodRange range) {
        BigDecimal spend = querySum(a.getId(), "EXPENSE", range);
        BigDecimal income = querySum(a.getId(), "INCOME", range);
        Long cnt = jdbc.queryForObject(
                "SELECT COUNT(*) FROM transactions WHERE account_id = ? AND status = 'CONFIRMED' AND tx_date >= ? AND tx_date < ?",
                Long.class, a.getId(), range.sqlStart(), range.sqlEndExclusive());
        return new AccountOverview(
                a.getId(), a.getName(), a.getInstitution(), a.getAccountType(), a.getPersonId(),
                a.getCurrentBalance(), a.getCreditLimit(), a.isIncludeInSafeToSpend(),
                spend, income, cnt != null ? cnt : 0L);
    }

    private BigDecimal querySum(String accountId, String type, PeriodRange range) {
        BigDecimal v = jdbc.queryForObject(
                "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE account_id = ? AND type = ? AND status = 'CONFIRMED' AND tx_date >= ? AND tx_date < ?",
                BigDecimal.class, accountId, type, range.sqlStart(), range.sqlEndExclusive());
        return v == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : v.setScale(2, RoundingMode.HALF_UP);
    }
}
