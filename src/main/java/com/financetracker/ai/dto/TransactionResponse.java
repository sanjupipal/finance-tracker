package com.financetracker.ai.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Read-model DTO for transactions. Entities never leave the service layer. */
public record TransactionResponse(
    String id,
    LocalDateTime txDate,
    BigDecimal amount,
    String currency,
    String type,
    String merchant,
    String categoryId,
    String categoryName,
    String personId,
    String accountId,
    String source,
    BigDecimal confidence,
    String status,
    String notes,
    String paymentMethod,
    String referenceId,
    String linkedTransactionId,
    String sourceDocumentId,
    String rawMessageId,
    String billId,
    boolean split,
    String subtype,
    List<SplitView> splits,
    List<String> tags,
    String flowDirection,
    String economicClass,
    String sourceEvidenceJson
) {
    public TransactionResponse(
            String id, LocalDateTime txDate, BigDecimal amount, String currency, String type,
            String merchant, String categoryId, String categoryName, String personId,
            String accountId, String source, BigDecimal confidence, String status, String notes) {
        this(id, txDate, amount, currency, type, merchant, categoryId, categoryName,
                personId, accountId, source, confidence, status, notes,
                null, null, null, null, null, null, false, null, List.of(), List.of(),
                null, null, null);
    }

    public TransactionResponse(
            String id, LocalDateTime txDate, BigDecimal amount, String currency, String type,
            String merchant, String categoryId, String categoryName, String personId,
            String accountId, String source, BigDecimal confidence, String status, String notes,
            String paymentMethod, String referenceId, String linkedTransactionId,
            String sourceDocumentId, String rawMessageId, String billId, boolean split,
            String subtype, List<SplitView> splits, List<String> tags) {
        this(id, txDate, amount, currency, type, merchant, categoryId, categoryName,
                personId, accountId, source, confidence, status, notes,
                paymentMethod, referenceId, linkedTransactionId, sourceDocumentId,
                rawMessageId, billId, split, subtype, splits, tags,
                null, null, null);
    }

    public record SplitView(String id, String categoryId, BigDecimal amount, String notes) {}
}
