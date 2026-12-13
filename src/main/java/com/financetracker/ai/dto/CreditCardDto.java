package com.financetracker.ai.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public final class CreditCardDto {
    private CreditCardDto() {}

    public record CreditCardRequest(
            @NotBlank @Size(max = 255) String cardName,
            @NotBlank @Size(max = 255) String bankName,
            @NotBlank @Size(max = 100) String holderName,
            @NotBlank @Size(max = 50) String cardNetwork,
            @NotBlank @Pattern(regexp = "\\d{4}", message = "last4 must be 4 digits") String last4,
            @Size(max = 10) String expiryDate,
            @DecimalMin("0.00") BigDecimal annualFee,
            @Min(1) @Max(31) Integer billingCycleDay,
            @Size(max = 30) String status,
            String rewardRules,
            @Size(max = 36) String accountId,
            @DecimalMin("0.00") BigDecimal statementBalance,
            @DecimalMin("0.00") BigDecimal minDue,
            @Min(1) @Max(31) Integer dueDay,
            @DecimalMin("0.00") BigDecimal creditLimit
    ) {}

    public record RecordCardPaymentRequest(
            @NotNull @DecimalMin("0.01") BigDecimal amount,
            @Size(max = 36) String sourceAccountId,
            LocalDate paymentDate,
            @Size(max = 300) String notes
    ) {}

    public record CreditCardView(
            String id,
            String cardName,
            String bankName,
            String holderName,
            String cardNetwork,
            String last4,
            String expiryDate,
            BigDecimal annualFee,
            Integer billingCycleDay,
            String status,
            String rewardRules,
            String accountId,
            BigDecimal statementBalance,
            BigDecimal minDue,
            Integer dueDay,
            BigDecimal creditLimit,
            LocalDateTime createdAt
    ) {}
}
