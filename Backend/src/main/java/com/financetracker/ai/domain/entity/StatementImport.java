package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Staged financial statement upload & reconciliation session. */
@Entity
@Table(name = "statement_imports")
@Getter
@Setter
@NoArgsConstructor
public class StatementImport {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "file_name", length = 255, nullable = false)
    private String fileName;

    @Column(name = "file_size", nullable = false)
    private long fileSize;

    @Column(name = "file_sha256", length = 64, nullable = false)
    private String fileSha256;

    @Column(name = "detected_format", length = 40, nullable = false)
    private String detectedFormat;

    @Column(name = "statement_category", length = 30, nullable = false)
    private String statementCategory = "BANK";

    @Column(name = "detected_bank", length = 120)
    private String detectedBank;

    @Column(name = "account_hint", length = 32)
    private String accountHint;

    @Column(name = "currency", length = 3, nullable = false)
    private String currency = "INR";

    @Column(name = "period_start")
    private LocalDate periodStart;

    @Column(name = "period_end")
    private LocalDate periodEnd;

    @Column(name = "page_count", nullable = false)
    private int pageCount = 1;

    @Column(name = "status", length = 30, nullable = false)
    private String status = "PREVIEW_READY";

    @Column(name = "validation_status", length = 30, nullable = false)
    private String validationStatus = "NEEDS_REVIEW";

    @Column(name = "parser_version", length = 40)
    private String parserVersion;

    @Column(name = "target_account_id", length = 36)
    private String targetAccountId;

    @Column(name = "target_person_id", length = 36)
    private String targetPersonId;

    @Column(name = "source_document_id", length = 36)
    private String sourceDocumentId;

    @Column(name = "import_batch_id", length = 36)
    private String importBatchId;

    @Column(name = "opening_balance", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal openingBalance;

    @Column(name = "closing_balance", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal closingBalance;

    @Column(name = "total_debits", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal totalDebits;

    @Column(name = "total_credits", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal totalCredits;

    @Column(name = "total_due", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal totalDue;

    @Column(name = "min_due", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal minDue;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "validation_json", columnDefinition = "TEXT")
    private String validationJson;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
