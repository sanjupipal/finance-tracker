package com.financetracker.ai.ingestion.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Canonical normalized financial statement record decoupled from persistence and UI.
 * All monetary fields use BigDecimal with scale 2 and HALF_UP rounding.
 */
@Getter
@Setter
@NoArgsConstructor
public class CanonicalStatementRow {

    private int rowIndex;
    private Integer sourcePage;
    private Integer sourceRow;
    private String extractionMethod;
    private String rawLine;

    private LocalDateTime txDate;
    private String txDateIso;
    private LocalDate valueDate;
    private LocalDate postingDate;

    private String description;
    private String merchant;
    private String referenceNumber;
    private String utrNumber;
    private String upiTransactionId;
    private String chequeNumber;

    private BigDecimal debitAmount;
    private BigDecimal creditAmount;
    private BigDecimal amount;
    private String currency = "INR";
    private String direction = "DEBIT";
    private BigDecimal runningBalance;

    private String accountIdentifier;
    private String accountType = "BANK";
    private String bankName;
    private String cardIdentifier;
    private String statementIdentifier;

    private String categoryId;
    private String txType = "EXPENSE";
    private String subtype;
    private String paymentChannel;

    private BigDecimal confidence = BigDecimal.valueOf(0.90);
    private String validationStatus = "READY";
    private String validationNotes;
    private String duplicateClass = "NEW";
    private String duplicateMatchTxId;
    private String txFingerprint;
    private boolean included = true;
}
