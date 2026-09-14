package com.financetracker.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateRuleRequest(
    @NotBlank(message = "Pattern is required")
    @Size(max = 150) String pattern,

    @NotBlank(message = "Merchant is required")
    @Size(max = 150) String merchantName,

    @NotBlank(message = "Category is required")
    @Size(max = 50) String categoryId
) {}
