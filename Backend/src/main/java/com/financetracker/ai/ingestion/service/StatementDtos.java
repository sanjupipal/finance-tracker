package com.financetracker.ai.ingestion.service;

import com.financetracker.ai.ingestion.validation.ValidationReport;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** API DTO contracts for the staged Bank/Card Statement Ingestion workflow. */
public final class StatementDtos {

    private StatementDtos() {}

    public record StatementSummaryDto(
            String id,
            String fileName,
            long fileSize,
            String detectedFormat,
            String statementCategory,
            String detectedBank,
            String accountHint,
            String currency,
            LocalDate periodStart,
            LocalDate periodEnd,
            int pageCount,
            String status,
            String validationStatus,
            String parserVersion,
            String targetAccountId,
            String targetPersonId,
            String importBatchId,
            LocalDateTime createdAt,
            ValidationReport validation
    ) {}

    public record StatementRowDto(
            String id,
            int rowIndex,
            Integer sourcePage,
            Integer sourceRow,
            String extractionMethod,
            String rawLine,
            String txDate,
            LocalDate valueDate,
            LocalDate postingDate,
            String description,
            String merchant,
            String referenceId,
            String utrNumber,
            String upiTxId,
            String chequeNumber,
            BigDecimal debitAmount,
            BigDecimal creditAmount,
            BigDecimal amount,
            String currency,
            String direction,
            BigDecimal runningBalance,
            String txType,
            String subtype,
            String paymentMethod,
            String categoryId,
            String cardLast4,
            BigDecimal confidence,
            String duplicateClass,
            String duplicateMatchTxId,
            String rowStatus,
            String validationNotes,
            boolean included,
            String persistedTxId
    ) {}

    public record StatementDetailDto(
            StatementSummaryDto statement,
            List<StatementRowDto> rows
    ) {}

    public record UpdateMetadataRequest(
            @Size(max = 120) String detectedBank,
            @Size(max = 30) String statementCategory,
            @Size(max = 32) String accountHint,
            @Size(max = 3) String currency,
            @Size(max = 36) String targetAccountId,
            @Size(max = 36) String targetPersonId
    ) {}

    public record UpdateRowRequest(
            @Size(max = 32) String txDate,
            @Size(max = 500) String description,
            @Size(max = 150) String merchant,
            @DecimalMin("0.01") BigDecimal amount,
            @Size(max = 20) String direction,
            @Size(max = 30) String txType,
            @Size(max = 50) String categoryId,
            Boolean included
    ) {}

    public record ConfirmStatementRequest(
            @Size(max = 36) String targetAccountId,
            @Size(max = 36) String targetPersonId,
            boolean acknowledgeReconciliationMismatch,
            boolean updateAccountBalance,
            boolean updateCardDues
    ) {}

    public record ConfirmResultDto(
            String statementId,
            String batchId,
            String accountId,
            int totalRows,
            int importedConfirmed,
            int importedReview,
            int skippedDuplicates,
            int skippedExcluded,
            int failedRows,
            String validationStatus
    ) {}
}
