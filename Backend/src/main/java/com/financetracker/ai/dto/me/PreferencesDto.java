package com.financetracker.ai.dto.me;

import com.financetracker.ai.domain.entity.UserPreference;
import java.time.LocalDateTime;

/** The caller's personal display/regional preferences. Contains no id, owner or profile fields. */
public record PreferencesDto(
    String language,
    String country,
    String state,
    String timezone,
    String dateFormat,
    String timeFormat,
    String firstDayOfWeek,
    String defaultCurrency,
    String currencyDisplayStyle,
    int decimalPrecision,
    boolean indianNumberGrouping,
    int financialYearStartMonth,
    int monthlyReportingStartDay,
    String defaultTxDateRange,
    String defaultDashboardPeriod,
    String theme,
    String layoutDensity,
    boolean sidebarCollapsed,
    String defaultLandingPage,
    String chartStyle,
    String tableDensity,
    boolean reducedMotion,
    boolean highContrast,
    LocalDateTime updatedAt
) {
  public static PreferencesDto of(UserPreference p) {
    return new PreferencesDto(p.getLanguage(), p.getCountry(), p.getState(), p.getTimezone(),
        p.getDateFormat(), p.getTimeFormat(), p.getFirstDayOfWeek(), p.getDefaultCurrency(),
        p.getCurrencyDisplayStyle(), p.getDecimalPrecision(), p.isIndianNumberGrouping(),
        p.getFinancialYearStartMonth(), p.getMonthlyReportingStartDay(), p.getDefaultTxDateRange(),
        p.getDefaultDashboardPeriod(), p.getTheme(), p.getLayoutDensity(), p.isSidebarCollapsed(),
        p.getDefaultLandingPage(), p.getChartStyle(), p.getTableDensity(), p.isReducedMotion(),
        p.isHighContrast(), p.getUpdatedAt());
  }
}
