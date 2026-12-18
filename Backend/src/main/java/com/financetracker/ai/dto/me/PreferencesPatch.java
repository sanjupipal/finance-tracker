package com.financetracker.ai.dto.me;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Partial update of the caller's preferences: a null field is left unchanged ({@code state} accepts an
 * empty string to clear it). Invalid values are rejected with 400, never clamped. Timezone and currency
 * need runtime lookups and are verified in {@code PreferencesMapper}.
 */
public record PreferencesPatch(
    @Pattern(regexp = "[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}", message = "language must be a BCP-47 tag such as en-IN")
    @Size(max = 20) String language,
    @Pattern(regexp = "[A-Z]{2}", message = "country must be two upper-case letters") String country,
    @Size(max = 80, message = "state must be at most 80 characters") String state,
    @Size(max = 64) String timezone,
    @Pattern(regexp = "DD/MM/YYYY|YYYY-MM-DD|MM/DD/YYYY",
        message = "dateFormat must be DD/MM/YYYY, YYYY-MM-DD or MM/DD/YYYY") String dateFormat,
    @Pattern(regexp = "12H|24H", message = "timeFormat must be 12H or 24H") String timeFormat,
    @Pattern(regexp = "MONDAY|SUNDAY|SATURDAY",
        message = "firstDayOfWeek must be MONDAY, SUNDAY or SATURDAY") String firstDayOfWeek,
    @Pattern(regexp = "[A-Z]{3}", message = "defaultCurrency must be a 3-letter ISO-4217 code") String defaultCurrency,
    @Pattern(regexp = "SYMBOL|CODE", message = "currencyDisplayStyle must be SYMBOL or CODE")
    String currencyDisplayStyle,
    @Min(value = 0, message = "decimalPrecision must be between 0 and 4")
    @Max(value = 4, message = "decimalPrecision must be between 0 and 4") Integer decimalPrecision,
    Boolean indianNumberGrouping,
    @Min(value = 1, message = "financialYearStartMonth must be between 1 and 12")
    @Max(value = 12, message = "financialYearStartMonth must be between 1 and 12") Integer financialYearStartMonth,
    @Min(value = 1, message = "monthlyReportingStartDay must be between 1 and 28")
    @Max(value = 28, message = "monthlyReportingStartDay must be between 1 and 28") Integer monthlyReportingStartDay,
    @Pattern(regexp = "30D|MONTH|90D|FY", message = "defaultTxDateRange must be 30D, MONTH, 90D or FY")
    String defaultTxDateRange,
    @Pattern(regexp = "MONTH|QUARTER|YEAR|FY|30D|90D",
        message = "defaultDashboardPeriod must be MONTH, QUARTER, YEAR, FY, 30D or 90D") String defaultDashboardPeriod,
    @Pattern(regexp = "light|dark|system", message = "theme must be light, dark or system") String theme,
    @Pattern(regexp = "comfortable|compact", message = "layoutDensity must be comfortable or compact")
    String layoutDensity,
    Boolean sidebarCollapsed,
    @Size(max = 50, message = "defaultLandingPage must be at most 50 characters")
    @Pattern(regexp = "/([A-Za-z0-9._~-]+(/[A-Za-z0-9._~-]+)*)?",
        message = "defaultLandingPage must be an in-app path starting with a single /") String defaultLandingPage,
    @Pattern(regexp = "BAR|LINE|AREA", message = "chartStyle must be BAR, LINE or AREA") String chartStyle,
    @Pattern(regexp = "COMFORTABLE|COMPACT", message = "tableDensity must be COMFORTABLE or COMPACT")
    String tableDensity,
    Boolean reducedMotion,
    Boolean highContrast
) {}
