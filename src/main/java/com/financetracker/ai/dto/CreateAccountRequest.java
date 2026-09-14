package com.financetracker.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateAccountRequest(
    @NotBlank(message = "Name is required")
    @Size(max = 100) String name,

    @NotBlank(message = "Institution is required")
    @Size(max = 100) String institution,

    @NotBlank
    @Pattern(regexp = "BANK|CREDIT_CARD|CASH|WALLET", message = "Unknown account type")
    String accountType,

    @Size(max = 36) String personId
) {}
