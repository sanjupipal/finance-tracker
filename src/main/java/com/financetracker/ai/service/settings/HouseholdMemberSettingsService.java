package com.financetracker.ai.service.settings;

import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Household Member configuration service: income normalization (annual->monthly),
 * data-quality integrity warnings (e.g. suspicious ₹12/month without auto-mutating),
 * archive/restore, and dependency-checked removal.
 */
@Service
public class HouseholdMemberSettingsService {

    public record HouseholdMemberDto(
            String id,
            String name,
            BigDecimal monthlyIncome,
            BigDecimal normalizedMonthlyIncome,
            String currency,
            boolean active,
            String relationship,
            String incomeType,
            String incomeFrequency,
            BigDecimal householdContributionPct,
            String employmentStatus,
            boolean primaryMember,
            String notes,
            String archivedAt,
            long linkedTransactionCount,
            long linkedAccountCount,
            List<String> qualityWarnings) {}

    public record UpsertMemberRequest(
            @NotBlank @Size(max = 100) String name,
            @NotNull @DecimalMin("0.00") BigDecimal monthlyIncome,
            @Size(max = 60) String relationship,
            @Size(max = 30) String incomeType,
            @Size(max = 20) String incomeFrequency,
            BigDecimal householdContributionPct,
            @Size(max = 40) String employmentStatus,
            Boolean primaryMember,
            @Size(max = 500) String notes) {}

    private final PersonRepository personRepo;
    private final AccountRepository accountRepo;
    private final JdbcTemplate jdbc;

    public HouseholdMemberSettingsService(
            PersonRepository personRepo, AccountRepository accountRepo, JdbcTemplate jdbc) {
        this.personRepo = personRepo;
        this.accountRepo = accountRepo;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<HouseholdMemberDto> listAll(boolean includeArchived) {
        return personRepo.findAll().stream()
                .filter(p -> includeArchived || p.isActive())
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public HouseholdMemberDto create(UpsertMemberRequest req) {
        Person p = new Person(UUID.randomUUID().toString(), req.name().trim(),
                req.monthlyIncome().setScale(2, RoundingMode.HALF_UP), "INR");
        applyFields(p, req);
        return toDto(personRepo.save(p));
    }

    @Transactional
    public HouseholdMemberDto update(String id, UpsertMemberRequest req) {
        Person p = personRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Household member not found: " + id));
        p.setName(req.name().trim());
        p.setMonthlyIncome(req.monthlyIncome().setScale(2, RoundingMode.HALF_UP));
        applyFields(p, req);
        return toDto(personRepo.save(p));
    }

    @Transactional
    public HouseholdMemberDto archive(String id) {
        Person p = personRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Household member not found: " + id));
        p.setActive(false);
        p.setArchivedAt(LocalDateTime.now());
        return toDto(personRepo.save(p));
    }

    @Transactional
    public HouseholdMemberDto restore(String id) {
        Person p = personRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Household member not found: " + id));
        p.setActive(true);
        p.setArchivedAt(null);
        return toDto(personRepo.save(p));
    }

    @Transactional
    public void deleteWithDependencyCheck(String id) {
        Person p = personRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Household member not found: " + id));
        long txCount = countTransactions(id);
        long accCount = countAccounts(id);
        if (txCount > 0 || accCount > 0) {
            throw new IllegalStateException(
                    "Cannot permanently delete member with " + txCount + " transaction(s) and "
                            + accCount + " account(s). Archive the member instead to preserve financial history.");
        }
        personRepo.delete(p);
    }

    private void applyFields(Person p, UpsertMemberRequest req) {
        if (req.relationship() != null && !req.relationship().isBlank()) {
            p.setRelationship(req.relationship().trim().toUpperCase(Locale.ROOT));
        }
        if (req.incomeType() != null && !req.incomeType().isBlank()) {
            p.setIncomeType(req.incomeType().trim().toUpperCase(Locale.ROOT));
        }
        if (req.incomeFrequency() != null && !req.incomeFrequency().isBlank()) {
            p.setIncomeFrequency(req.incomeFrequency().trim().toUpperCase(Locale.ROOT));
        }
        if (req.householdContributionPct() != null) {
            BigDecimal pct = req.householdContributionPct();
            if (pct.compareTo(BigDecimal.ZERO) < 0 || pct.compareTo(new BigDecimal("100")) > 0) {
                throw new IllegalArgumentException("Household contribution must be between 0 and 100.");
            }
            p.setHouseholdContributionPct(pct.setScale(2, RoundingMode.HALF_UP));
        }
        if (req.employmentStatus() != null && !req.employmentStatus().isBlank()) {
            p.setEmploymentStatus(req.employmentStatus().trim().toUpperCase(Locale.ROOT));
        }
        if (req.primaryMember() != null) {
            p.setPrimaryMember(req.primaryMember());
        }
        if (req.notes() != null) {
            p.setNotes(req.notes().trim());
        }
    }

    private HouseholdMemberDto toDto(Person p) {
        BigDecimal monthly = computeMonthlyEquivalent(p.getMonthlyIncome(), p.getIncomeFrequency());
        long txCount = countTransactions(p.getId());
        long accCount = countAccounts(p.getId());
        List<String> warnings = evaluateQualityWarnings(p, monthly);
        return new HouseholdMemberDto(
                p.getId(), p.getName(), p.getMonthlyIncome(), monthly, p.getCurrency(),
                p.isActive(), p.getRelationship(), p.getIncomeType(), p.getIncomeFrequency(),
                p.getHouseholdContributionPct(), p.getEmploymentStatus(), p.isPrimaryMember(),
                p.getNotes(), p.getArchivedAt() != null ? p.getArchivedAt().toString() : null,
                txCount, accCount, warnings);
    }

    public static BigDecimal computeMonthlyEquivalent(BigDecimal amount, String frequency) {
        if (amount == null) return BigDecimal.ZERO;
        if ("ANNUAL".equalsIgnoreCase(frequency)) {
            return amount.divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP);
        }
        if ("QUARTERLY".equalsIgnoreCase(frequency)) {
            return amount.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
        }
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    public static List<String> evaluateQualityWarnings(Person p, BigDecimal monthlyEq) {
        List<String> warnings = new ArrayList<>();
        if (monthlyEq.compareTo(BigDecimal.ZERO) == 0 && "EMPLOYED".equalsIgnoreCase(p.getEmploymentStatus())) {
            warnings.add("Employed member has ₹0 configured income — review if income should be added.");
        } else if (monthlyEq.compareTo(BigDecimal.ZERO) > 0 && monthlyEq.compareTo(new BigDecimal("100.00")) < 0) {
            warnings.add("Suspiciously low monthly income (₹" + monthlyEq.toPlainString()
                    + ") — possible typo or placeholder; verify without altering actual ledger.");
        }
        if (p.getName() != null && p.getName().trim().length() <= 2) {
            warnings.add("Short member name ('" + p.getName() + "') — consider using full display name for clarity.");
        }
        return warnings;
    }

    private long countTransactions(String personId) {
        Integer c = jdbc.queryForObject(
                "SELECT COUNT(*) FROM transactions WHERE person_id=?", Integer.class, personId);
        return c != null ? c : 0L;
    }

    private long countAccounts(String personId) {
        return accountRepo.findAll().stream().filter(a -> personId.equals(a.getPersonId())).count();
    }
}
