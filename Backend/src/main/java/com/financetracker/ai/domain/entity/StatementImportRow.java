package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Raw + normalized extracted transaction row staged under StatementImport for preview & edit. */
@Entity
@Table(name = "statement_import_rows")
@Getter
@Setter
@NoArgsConstructor
public class StatementImportRow {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "statement_import_id", length = 36, nullable = false)
    private String statementImportId;

    @Column(name = "row_index", nullable = false)
    private int rowIndex;

    @Column(name = "source_page")
    private Integer sourcePage;

    @Column(name = "source_row")
    private Integer sourceRow;

    @Column(name = "extraction_method", length = 40)
    private String extractionMethod;

    @Column(name = "raw_line", columnDefinition = "TEXT")
    private String rawLine;

    @Column(name = "tx_date", length = 32)
    private String txDate;

    @Column(name = "value_date")
    private LocalDate valueDate;

    @Column(name = "posting_date")
    private LocalDate postingDate;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "merchant", length = 150)
    private String merchant;

    @Column(name = "reference_id", length = 100)
    private String referenceId;

    @Column(name = "utr_number", length = 64)
    private String utrNumber;

    @Column(name = "upi_tx_id", length = 80)
    private String upiTxId;

    @Column(name = "cheque_number", length = 40)
    private String chequeNumber;

    @Column(name = "debit_amount", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal debitAmount;

    @Column(name = "credit_amount", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal creditAmount;

    @Column(name = "amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal amount;

    @Column(name = "currency", length = 3, nullable = false)
    private String currency = "INR";

    @Column(name = "direction", length = 20, nullable = false)
    private String direction = "DEBIT";

    @Column(name = "running_balance", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal runningBalance;

    @Column(name = "tx_type", length = 30, nullable = false)
    private String txType = "EXPENSE";

    @Column(name = "subtype", length = 50)
    private String subtype;

    @Column(name = "payment_method", length = 50)
    private String paymentMethod;

    @Column(name = "category_id", length = 50)
    private String categoryId;

    @Column(name = "card_last4", length = 4)
    private String cardLast4;

    @Column(name = "confidence", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal confidence = BigDecimal.valueOf(0.90);

    @Column(name = "duplicate_class", length = 30, nullable = false)
    private String duplicateClass = "NEW";

    @Column(name = "duplicate_match_tx_id", length = 36)
    private String duplicateMatchTxId;

    @Column(name = "row_status", length = 30, nullable = false)
    private String rowStatus = "READY";

    @Column(name = "validation_notes", columnDefinition = "TEXT")
    private String validationNotes;

    @Column(name = "included", nullable = false)
    private boolean included = true;

    @Column(name = "tx_fingerprint", length = 64)
    private String txFingerprint;

    @Column(name = "persisted_tx_id", length = 36)
    private String persistedTxId;
}
