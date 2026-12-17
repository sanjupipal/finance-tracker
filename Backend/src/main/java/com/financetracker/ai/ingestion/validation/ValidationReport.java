package com.financetracker.ai.ingestion.validation;

import java.math.BigDecimal;
import java.util.List;

/** Structured deterministic financial reconciliation report for an imported statement. */
public record ValidationReport(
        String status,
        int totalRows,
        int validRows,
        int needsReviewRows,
        int invalidRows,
        int excludedRows,
        int duplicateRows,
        String sortOrder,
        BigDecimal computedDebits,
        BigDecimal computedCredits,
        BigDecimal openingBalance,
        BigDecimal closingBalance,
        BigDecimal expectedClosingBalance,
        BigDecimal balanceDelta,
        boolean balanceCheckApplicable,
        boolean balanceMatched,
        int runningBalanceBreaks,
        BigDecimal previousCardBalance,
        BigDecimal totalAmountDue,
        BigDecimal expectedCardDue,
        List<String> checks,
        List<String> warnings
) {}
