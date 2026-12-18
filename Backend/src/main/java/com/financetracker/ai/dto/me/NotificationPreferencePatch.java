package com.financetracker.ai.dto.me;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;

/**
 * Partial update: a null field is left unchanged. For the two quiet-hour fields an empty string clears
 * the value. Out-of-range values are rejected, never clamped.
 */
public record NotificationPreferencePatch(
    Boolean enabled,
    @DecimalMin(value = "0", message = "Threshold cannot be negative")
    @Digits(integer = 13, fraction = 2, message = "Threshold allows at most 13 integer and 2 decimal digits")
    BigDecimal thresholdValue,
    @Pattern(regexp = "IMMEDIATE|DAILY|DAILY_DIGEST|WEEKLY",
        message = "Frequency must be one of IMMEDIATE, DAILY, DAILY_DIGEST, WEEKLY")
    String frequency,
    Boolean inAppEnabled,
    Boolean emailEnabled,
    @Pattern(regexp = "|([01]\\d|2[0-3]):[0-5]\\d", message = "Quiet hours must be HH:mm")
    String quietHoursStart,
    @Pattern(regexp = "|([01]\\d|2[0-3]):[0-5]\\d", message = "Quiet hours must be HH:mm")
    String quietHoursEnd
) {}
