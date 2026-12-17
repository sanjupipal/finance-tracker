package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreateAccountRequest(
    @NotBlank(message = "Name is required")
    @Size(max = 100) String name,

    @NotBlank(message = "Institution is required")
    @Size(max = 100) String institution,

    @NotBlank
    @Pattern(
        regexp = "BANK|SAVINGS|CURRENT|CREDIT_CARD|DEBIT_CARD|UPI|WALLET|CASH|INVESTMENT|LOAN",
        message = "Unknown account type")
    String accountType,

    @Size(max = 36) String personId,
    BigDecimal currentBalance,
    @DecimalMin("0.00") BigDecimal creditLimit,
    Boolean includeInSafeToSpend
) {
    public CreateAccountRequest(String name, String institution, String accountType, String personId) {
        this(name, institution, accountType, personId, null, null, null);
    }
}
