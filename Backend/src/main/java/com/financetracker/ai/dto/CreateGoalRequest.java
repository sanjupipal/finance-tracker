package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;

public record CreateGoalRequest(
    @NotBlank(message = "Name is required")
    @Size(max = 100) String name,

    @NotNull(message = "Target is required")
    @DecimalMin(value = "0.01", message = "Target must be positive")
    BigDecimal targetAmount,

    @DecimalMin(value = "0.00", message = "Monthly contribution cannot be negative")
    BigDecimal monthlyContribution,

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate targetDate
) {}
