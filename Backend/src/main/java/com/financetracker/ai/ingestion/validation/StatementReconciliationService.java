package com.financetracker.ai.ingestion.validation;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Validates extracted bank & credit card statements using BigDecimal arithmetic:
 * chronological sort detection, running balance continuity, bank Opening+Credits-Debits=Closing,
 * and independent credit card liability reconciliation.
 */
@Service
public class StatementReconciliationService {

    private final BigDecimal tolerance;

    public StatementReconciliationService(
            @Value("${app.statement.reconcile-tolerance:0.01}") BigDecimal tolerance) {
        this.tolerance = tolerance != null ? tolerance : new BigDecimal("0.01");
    }

    public ValidationReport reconcile(StatementMetadata meta, List<CanonicalStatementRow> rows) {
        List<String> checks = new ArrayList<>();
        List<String> warnings = new ArrayList<>(meta.getWarnings());
        Set<String> currencies = new LinkedHashSet<>();

        BigDecimal totalDebits = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalCredits = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        int valid = 0, needsReview = 0, invalid = 0, excluded = 0, duplicates = 0, failedAttempts = 0;

        for (CanonicalStatementRow r : rows) {
            if ("EXACT_DUPLICATE".equals(r.getDuplicateClass()) || "PROBABLE_DUPLICATE".equals(r.getDuplicateClass())) {
                duplicates++;
            }
            if (r.getCurrency() != null) currencies.add(r.getCurrency());
        }

        String primaryCurrency = currencies.size() == 1 ? currencies.iterator().next() : null;
        for (CanonicalStatementRow r : rows) {
            boolean isExactDup = "EXACT_DUPLICATE".equals(r.getDuplicateClass());
            boolean isFailedAttempt = "FAILED_ATTEMPT".equals(r.getValidationStatus());
            // Statement balance math must still count valid EXACT_DUPLICATE rows so overlapping re-uploads reconcile cleanly
            if (!r.isIncluded() && !isExactDup) {
                excluded++;
                if (isFailedAttempt) failedAttempts++;
                continue;
            }
            if (!r.isIncluded() && isExactDup) {
                excluded++;
            }
            if (r.getAmount() == null || r.getAmount().compareTo(BigDecimal.ZERO) <= 0 || r.getTxDate() == null) {
                if (r.isIncluded()) {
                    invalid++;
                    r.setValidationStatus("INVALID");
                    if (r.getTxDate() == null && (r.getValidationNotes() == null || r.getValidationNotes().isBlank())) {
                        r.setValidationNotes("Missing or unreadable transaction date.");
                    }
                }
            } else if (r.isIncluded() && "NEEDS_REVIEW".equals(r.getValidationStatus())) {
                needsReview++;
            } else if (r.isIncluded()) {
                valid++;
            }
            boolean sameCcy = primaryCurrency == null || primaryCurrency.equals(r.getCurrency());
            if (sameCcy && r.getAmount() != null && r.getAmount().compareTo(BigDecimal.ZERO) > 0) {
                if ("CREDIT".equalsIgnoreCase(r.getDirection())) {
                    totalCredits = totalCredits.add(r.getAmount()).setScale(2, RoundingMode.HALF_UP);
                } else {
                    totalDebits = totalDebits.add(r.getAmount()).setScale(2, RoundingMode.HALF_UP);
                }
            }
        }

        if (currencies.size() > 1) {
            warnings.add("Mixed currencies detected in statement: " + currencies + ". Multi-currency ledger conversion not applied automatically.");
        }
        if (failedAttempts > 0) {
            warnings.add("Excluded " + failedAttempts + " failed/declined transaction attempt(s) from totals.");
        }

        String sortOrder = detectSortOrder(rows);
        int runningBreaks = checkRunningBalanceContinuity(rows, sortOrder, checks);

        BigDecimal open = meta.getOpeningBalance();
        BigDecimal close = meta.getClosingBalance();
        BigDecimal prevCard = meta.getPreviousBalance();
        BigDecimal due = meta.getTotalAmountDue();

        boolean balanceApplicable = false;
        boolean balanceMatched = true;
        BigDecimal expectedClosing = null;
        BigDecimal delta = null;
        BigDecimal expectedCardDue = null;

        if (meta.getStatementKind() == StatementKind.CREDIT_CARD && prevCard != null && due != null) {
            balanceApplicable = true;
            expectedCardDue = prevCard.add(totalDebits).subtract(totalCredits).setScale(2, RoundingMode.HALF_UP);
            delta = due.subtract(expectedCardDue).setScale(2, RoundingMode.HALF_UP);
            balanceMatched = delta.abs().compareTo(tolerance) <= 0;
            checks.add(balanceMatched
                    ? "Credit card due reconciled (Prev " + prevCard + " + Charges " + totalDebits + " - Credits " + totalCredits + " = " + due + ")."
                    : "Credit card due mismatch: expected " + expectedCardDue + " vs statement Total Due " + due + " (delta " + delta + ").");
        } else if (open != null && close != null) {
            balanceApplicable = true;
            expectedClosing = open.add(totalCredits).subtract(totalDebits).setScale(2, RoundingMode.HALF_UP);
            delta = close.subtract(expectedClosing).setScale(2, RoundingMode.HALF_UP);
            balanceMatched = delta.abs().compareTo(tolerance) <= 0;
            checks.add(balanceMatched
                    ? "Bank closing balance reconciled (Open " + open + " + Cr " + totalCredits + " - Dr " + totalDebits + " = " + close + ")."
                    : "Closing balance mismatch: expected " + expectedClosing + " vs statement " + close + " (delta " + delta + ").");
        } else {
            checks.add("Statement header did not include both opening and closing balances; relied on row-level validation.");
        }

        String status = decideStatus(rows.size(), includedCount(rows), invalid, needsReview,
                balanceApplicable, balanceMatched, runningBreaks, warnings, duplicates);

        return new ValidationReport(
                status, rows.size(), valid, needsReview, invalid, excluded, duplicates, sortOrder,
                totalDebits, totalCredits, open, close, expectedClosing, delta,
                balanceApplicable, balanceMatched, runningBreaks, prevCard, due, expectedCardDue,
                checks, warnings);
    }

    private static int includedCount(List<CanonicalStatementRow> rows) {
        return (int) rows.stream().filter(CanonicalStatementRow::isIncluded).count();
    }

    private String decideStatus(
            int totalRows, int includedRows, int invalid, int needsReview,
            boolean balanceApplicable, boolean balanceMatched, int runningBreaks,
            List<String> warnings, int duplicates) {
        if (totalRows == 0) return "FAILED";
        if (balanceApplicable && !balanceMatched) return "FAILED";
        if (includedRows > 0 && invalid > Math.max(1, includedRows / 3)) return "FAILED";
        if (invalid > 0 || needsReview > 0 || runningBreaks > 0 || !balanceApplicable) {
            return invalid == 0 && needsReview == 0 && runningBreaks == 0
                    ? (warnings.isEmpty() && duplicates == 0 ? "PASSED" : "PASSED_WITH_WARNINGS")
                    : "NEEDS_REVIEW";
        }
        return warnings.isEmpty() && duplicates == 0 ? "PASSED" : "PASSED_WITH_WARNINGS";
    }

    private static String detectSortOrder(List<CanonicalStatementRow> rows) {
        int asc = 0, desc = 0;
        for (int i = 1; i < rows.size(); i++) {
            var prev = rows.get(i - 1).getTxDate();
            var curr = rows.get(i).getTxDate();
            if (prev == null || curr == null) continue;
            if (curr.isAfter(prev)) asc++;
            else if (curr.isBefore(prev)) desc++;
        }
        return desc > asc ? "DESC" : "ASC";
    }

    private int checkRunningBalanceContinuity(List<CanonicalStatementRow> rows, String sortOrder, List<String> checks) {
        List<CanonicalStatementRow> chrono = new ArrayList<>();
        for (CanonicalStatementRow r : rows) {
            if ((r.isIncluded() || "EXACT_DUPLICATE".equals(r.getDuplicateClass()))
                    && r.getRunningBalance() != null && r.getAmount() != null) {
                chrono.add(r);
            }
        }
        if (chrono.size() < 2) return 0;
        if ("DESC".equals(sortOrder)) {
            java.util.Collections.reverse(chrono);
        }
        int breaks = 0;
        int checked = 0;
        for (int i = 1; i < chrono.size(); i++) {
            CanonicalStatementRow prev = chrono.get(i - 1);
            CanonicalStatementRow curr = chrono.get(i);
            BigDecimal signed = "CREDIT".equalsIgnoreCase(curr.getDirection())
                    ? curr.getAmount() : curr.getAmount().negate();
            BigDecimal expected = prev.getRunningBalance().add(signed).setScale(2, RoundingMode.HALF_UP);
            BigDecimal diff = curr.getRunningBalance().subtract(expected).abs();
            checked++;
            if (diff.compareTo(tolerance) > 0) {
                breaks++;
                curr.setValidationNotes("Running balance discontinuity: expected " + expected
                        + " vs actual " + curr.getRunningBalance());
                if ("READY".equals(curr.getValidationStatus())) {
                    curr.setValidationStatus("NEEDS_REVIEW");
                }
            }
        }
        if (checked > 0) {
            checks.add(breaks == 0
                    ? "Running balance continuity verified across " + checked + " transitions (" + sortOrder + ")."
                    : "Running balance discontinuity on " + breaks + " of " + checked + " transitions.");
        }
        return breaks;
    }
}
