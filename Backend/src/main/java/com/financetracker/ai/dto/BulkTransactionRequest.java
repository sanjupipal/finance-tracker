package com.financetracker.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

public record BulkTransactionRequest(
        @NotEmpty(message = "At least one transaction id is required")
        List<String> transactionIds,

        @NotBlank
        @Pattern(regexp = "CATEGORIZE|CONFIRM|DELETE|SET_TYPE",
                message = "Action must be CATEGORIZE, CONFIRM, DELETE, or SET_TYPE")
        String action,

        @Size(max = 50) String categoryId,
        @Size(max = 30) String type
) {}
