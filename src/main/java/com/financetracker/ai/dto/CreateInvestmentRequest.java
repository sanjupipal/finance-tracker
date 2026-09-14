package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;

public record CreateInvestmentRequest(
    @NotBlank(message = "Name is required")
    @Size(max = 100) String name,

    @NotBlank
    @Pattern(regexp = "MUTUAL_FUND|SIP|GOLD|STOCKS|RETIREMENT",
        message = "Unknown investment type")
    String type,

    @NotNull(message = "Amount is required")
    @DecimalMin(value = "0.01", message = "Amount must be positive")
    BigDecimal contributionAmount,

    @NotNull(message = "Date is required")
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate investmentDate,

    @Size(max = 36) String personId,
    @Size(max = 1000) String notes
) {}
