package com.financetracker.ai.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;

public record TransactionSearchRequest(
    @Size(max = 150) String merchant,
    @Size(max = 50) String categoryId,
    @Size(max = 36) String personId,
    @Size(max = 36) String accountId,
    @Size(max = 30) String status,
    @Size(max = 10) String fromDate,
    @Size(max = 10) String toDate,
    @Min(0) @Max(500) int limit,
    @Size(max = 30) String type,
    @Size(max = 64) String tag,
    @Size(max = 100) List<@Size(max = 36) String> ids
) {
    public TransactionSearchRequest(
            String merchant, String categoryId, String personId,
            String accountId, String status, String fromDate, String toDate, int limit) {
        this(merchant, categoryId, personId, accountId, status, fromDate, toDate, limit, null, null, null);
    }

    public TransactionSearchRequest(
            String merchant, String categoryId, String personId,
            String accountId, String status, String fromDate, String toDate,
            int limit, String type, String tag) {
        this(merchant, categoryId, personId, accountId, status, fromDate, toDate, limit, type, tag, null);
    }
}
