package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Bill;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.repository.jpa.BillRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class BillService {

    private final BillRepository bills;
    private final JpaTransactionRepository transactions;
    private EntityCleanupService cleanup;

    @Autowired(required = false)
    public void setCleanup(EntityCleanupService cleanup) { this.cleanup = cleanup; }

    public BillService(BillRepository bills, JpaTransactionRepository transactions) {
        this.bills = bills;
        this.transactions = transactions;
    }

    public record CreateBillRequest(
            @NotBlank String name,
            String merchantPattern,
            @NotNull @DecimalMin("0.01") BigDecimal amount,
            Boolean variableAmount,
            String cadence,
            Integer dueDay,
            @NotNull LocalDate nextDueDate,
            String categoryId,
            String accountId,
            Boolean autoPay,
            Integer reminderDaysBefore,
            String notes
    ) {}

    public record CandidatePayment(String id, String txDate, String merchant, BigDecimal amount) {}

    public record BillView(
            String id, String name, String merchantPattern, BigDecimal amount, boolean variableAmount,
            String cadence, Integer dueDay, LocalDate nextDueDate, String categoryId, String accountId,
            boolean autoPay, String status, String lastPaidTxId, LocalDate lastPaidDate,
            long daysUntilDue, List<String> candidatePaymentTxIds, List<CandidatePayment> candidatePayments
    ) {}

    public record RecurringPattern(
            String merchant,
            BigDecimal estimatedAmount,
            String cadence,
            int occurrences,
            LocalDate lastCharged,
            LocalDate nextExpectedDue,
            boolean trackedAsBill
    ) {}

    @Transactional(readOnly = true)
    public List<BillView> listAll() {
        List<Transaction> recentConfirmed = transactions.findByStatusAndOwnerUserId("CONFIRMED", CurrentUser.requireUserId());
        return bills.findByOwnerUserIdOrderByNextDueDateAsc(CurrentUser.requireUserId()).stream()
                .map(b -> toView(b, recentConfirmed))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BillView> upcoming(int days) {
        LocalDate cutoff = LocalDate.now().plusDays(Math.max(1, days));
        List<Transaction> confirmed = transactions.findByStatusAndOwnerUserId("CONFIRMED", CurrentUser.requireUserId());
        return bills.findByOwnerUserIdOrderByNextDueDateAsc(CurrentUser.requireUserId()).stream()
                .filter(b -> !"PAID".equals(b.getStatus()) && !"SKIPPED".equals(b.getStatus())
                        && !"PAUSED".equals(b.getStatus()))
                .filter(b -> !b.getNextDueDate().isAfter(cutoff))
                .map(b -> toView(b, confirmed))
                .toList();
    }

    @Transactional
    public BillView create(CreateBillRequest req) {
        String id = UUID.randomUUID().toString();
        Bill bill = new Bill(id, req.name().trim(),
                req.amount().setScale(2, RoundingMode.HALF_UP),
                req.cadence() != null ? req.cadence().toUpperCase(Locale.ROOT) : "MONTHLY",
                req.nextDueDate());
        bill.setMerchantPattern(req.merchantPattern() != null && !req.merchantPattern().isBlank()
                ? req.merchantPattern().trim().toUpperCase(Locale.ROOT)
                : req.name().trim().toUpperCase(Locale.ROOT));
        bill.setVariableAmount(Boolean.TRUE.equals(req.variableAmount()));
        bill.setDueDay(req.dueDay() != null ? req.dueDay() : req.nextDueDate().getDayOfMonth());
        bill.setCategoryId(req.categoryId());
        bill.setAccountId(req.accountId());
        bill.setAutoPay(Boolean.TRUE.equals(req.autoPay()));
        bill.setReminderDaysBefore(req.reminderDaysBefore() != null ? req.reminderDaysBefore() : 3);
        bill.setNotes(req.notes());
        bill.setStatus(computeStatus(bill));
        bills.save(bill);
        return toView(bill, List.of());
    }

    @Transactional
    public BillView markPaid(String billId, String transactionId) {
        Bill bill = OwnedAccess.require(bills.findById(billId), Bill::getOwnerUserId, "Bill", billId);
        LocalDate paidDate = LocalDate.now();
        if (transactionId != null && !transactionId.isBlank()) {
            Transaction tx = OwnedAccess.require(transactions.findById(transactionId), Transaction::getOwnerUserId,
                    "Transaction", transactionId);
            tx.setBillId(bill.getId());
            transactions.save(tx);
            if (tx.getTxDate() != null) {
                paidDate = tx.getTxDate().toLocalDate();
            }
            bill.setLastPaidTxId(tx.getId());
        }
        bill.setLastPaidDate(paidDate);
        if ("ONE_TIME".equalsIgnoreCase(bill.getCadence())) {
            bill.setStatus("PAID");
        } else {
            bill.setNextDueDate(advanceDueDate(bill.getNextDueDate(), bill.getCadence()));
            bill.setStatus("UPCOMING");
        }
        bills.save(bill);
        return toView(bill, List.of());
    }

    @Transactional
    public BillView skip(String billId) {
        Bill bill = OwnedAccess.require(bills.findById(billId), Bill::getOwnerUserId, "Bill", billId);
        if ("ONE_TIME".equalsIgnoreCase(bill.getCadence())) {
            bill.setStatus("SKIPPED");
        } else {
            bill.setNextDueDate(advanceDueDate(bill.getNextDueDate(), bill.getCadence()));
            bill.setStatus(computeStatus(bill));
        }
        bills.save(bill);
        return toView(bill, List.of());
    }

    @Transactional
    public void delete(String billId) {
        Bill bill = OwnedAccess.require(bills.findById(billId), Bill::getOwnerUserId, "Bill", billId);
        if (cleanup != null) cleanup.deleteBillSafely(bill.getId());
        else bills.delete(bill);
    }

    /**
     * Cadence-verified recurring expense detector. Only considers CONFIRMED EXPENSE
     * transactions with at least 2 occurrences separated by realistic billing intervals.
     */
    @Transactional(readOnly = true)
    public List<RecurringPattern> detectRecurringPatterns() {
        List<Transaction> confirmed = transactions.findByStatusAndOwnerUserId("CONFIRMED", CurrentUser.requireUserId()).stream()
                .filter(t -> "EXPENSE".equalsIgnoreCase(t.getType())
                        && t.getMerchant() != null && !t.getMerchant().isBlank()
                        && t.getTxDate() != null)
                .toList();
        Map<String, List<Transaction>> byMerchant = confirmed.stream()
                .collect(Collectors.groupingBy(t -> t.getMerchant().trim().toUpperCase(Locale.ROOT)));
        List<Bill> existingBills = bills.findByOwnerUserId(CurrentUser.requireUserId());

        List<RecurringPattern> results = new ArrayList<>();
        for (var entry : byMerchant.entrySet()) {
            List<Transaction> list = new ArrayList<>(entry.getValue());
            if (list.size() < 2) continue;
            list.sort(Comparator.comparing(Transaction::getTxDate));

            BigDecimal avg = list.stream().map(Transaction::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(list.size()), 2, RoundingMode.HALF_UP);
            BigDecimal tolerance = avg.multiply(BigDecimal.valueOf(0.10));
            boolean amountsConsistent = list.stream()
                    .allMatch(t -> t.getAmount().subtract(avg).abs().compareTo(tolerance) <= 0);
            if (!amountsConsistent) continue;

            String cadence = inferCadence(list);
            if (cadence == null) continue;

            LocalDate lastDate = list.get(list.size() - 1).getTxDate().toLocalDate();
            LocalDate nextExpected = advanceDueDate(lastDate, cadence);
            String merchant = entry.getKey();
            boolean tracked = existingBills.stream().anyMatch(b -> b.getMerchantPattern() != null
                    && merchant.contains(b.getMerchantPattern().toUpperCase(Locale.ROOT)));

            results.add(new RecurringPattern(
                    merchant, avg, cadence, list.size(), lastDate, nextExpected, tracked));
        }
        results.sort(Comparator.comparing(RecurringPattern::estimatedAmount).reversed());
        return results;
    }

    private static String inferCadence(List<Transaction> sorted) {
        long totalGapDays = 0;
        int gaps = 0;
        for (int i = 1; i < sorted.size(); i++) {
            long days = ChronoUnit.DAYS.between(
                    sorted.get(i - 1).getTxDate().toLocalDate(),
                    sorted.get(i).getTxDate().toLocalDate());
            if (days < 7) continue; // ignore same-week duplicate orders
            totalGapDays += days;
            gaps++;
        }
        if (gaps == 0) return null;
        double avgGap = (double) totalGapDays / gaps;
        if (avgGap >= 24 && avgGap <= 36) return "MONTHLY";
        if (avgGap >= 80 && avgGap <= 100) return "QUARTERLY";
        if (avgGap >= 345 && avgGap <= 385) return "YEARLY";
        return null;
    }

    private static LocalDate advanceDueDate(LocalDate current, String cadence) {
        return switch (cadence == null ? "MONTHLY" : cadence.toUpperCase(Locale.ROOT)) {
            case "WEEKLY" -> current.plusWeeks(1);
            case "QUARTERLY" -> current.plusMonths(3);
            case "YEARLY", "ANNUAL" -> current.plusYears(1);
            default -> current.plusMonths(1);
        };
    }

    private static String computeStatus(Bill b) {
        if ("PAID".equals(b.getStatus()) || "SKIPPED".equals(b.getStatus())
                || "PAUSED".equals(b.getStatus())) {
            return b.getStatus();
        }
        LocalDate today = LocalDate.now();
        if (b.getNextDueDate().isBefore(today)) return "OVERDUE";
        if (!b.getNextDueDate().isAfter(today.plusDays(Math.max(1, b.getReminderDaysBefore())))) {
            return "DUE_SOON";
        }
        return "UPCOMING";
    }

    private BillView toView(Bill b, List<Transaction> confirmed) {
        long days = ChronoUnit.DAYS.between(LocalDate.now(), b.getNextDueDate());
        String effectiveStatus = computeStatus(b);
        List<String> candidates = new ArrayList<>();
        List<CandidatePayment> candidateDetails = new ArrayList<>();
        if (b.getMerchantPattern() != null && !b.getMerchantPattern().isBlank()) {
            String pat = b.getMerchantPattern().toUpperCase(Locale.ROOT);
            for (Transaction tx : confirmed) {
                if (tx.getTxDate() == null || tx.getMerchant() == null) continue;
                if (!"EXPENSE".equals(tx.getType()) && !"TRANSFER".equals(tx.getType())) continue;
                if (tx.getMerchant().toUpperCase(Locale.ROOT).contains(pat)
                        && Math.abs(ChronoUnit.DAYS.between(tx.getTxDate().toLocalDate(), b.getNextDueDate())) <= 15) {
                    candidates.add(tx.getId());
                    candidateDetails.add(new CandidatePayment(tx.getId(),
                            tx.getTxDate().toLocalDate().toString(), tx.getMerchant(), tx.getAmount()));
                }
            }
        }
        return new BillView(
                b.getId(), b.getName(), b.getMerchantPattern(), b.getAmount(), b.isVariableAmount(),
                b.getCadence(), b.getDueDay(), b.getNextDueDate(), b.getCategoryId(), b.getAccountId(),
                b.isAutoPay(), effectiveStatus, b.getLastPaidTxId(), b.getLastPaidDate(),
                days, candidates, candidateDetails);
    }

    /** Backwards-compatible map format for /api/v1/subscriptions. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> subscriptionsAsMaps() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (RecurringPattern p : detectRecurringPatterns()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("merchant", p.merchant());
            m.put("monthlyAmount", p.estimatedAmount());
            m.put("cadence", p.cadence());
            m.put("occurrences", p.occurrences());
            m.put("lastCharged", p.lastCharged().toString());
            m.put("nextExpectedDue", p.nextExpectedDue().toString());
            m.put("trackedAsBill", p.trackedAsBill());
            out.add(m);
        }
        return out;
    }
}
