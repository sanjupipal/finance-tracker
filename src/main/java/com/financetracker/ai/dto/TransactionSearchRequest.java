package com.financetracker.ai.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record TransactionSearchRequest(
    @Size(max = 150) String merchant,
    @Size(max = 50) String categoryId,
    @Size(max = 36) String personId,
    @Size(max = 36) String accountId,
    @Size(max = 30) String status,
    @Size(max = 10) String fromDate,
    @Size(max = 10) String toDate,
    @Min(1) @Max(500) int limit
) {}