package com.financetracker.ai.service.me;

import com.financetracker.ai.domain.entity.UserPreference;
import com.financetracker.ai.dto.me.PreferencesPatch;
import com.financetracker.ai.exception.ApiException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Currency;
import org.springframework.http.HttpStatus;

/**
 * Applies a partial preferences update to an entity. Bean-validation on {@link PreferencesPatch} covers
 * enumerations and ranges; this class adds the checks that need runtime lookups (timezone, ISO-4217) and
 * performs them for the whole patch before any field is touched, so a rejected patch changes nothing.
 */
final class PreferencesMapper {

  private PreferencesMapper() {}

  static void validate(PreferencesPatch p) {
    if (p.timezone() != null && !ZoneId.getAvailableZoneIds().contains(p.timezone())) {
      throw bad("timezone must be a valid IANA zone id such as Asia/Kolkata");
    }
    if (p.defaultCurrency() != null && !isIsoCurrency(p.defaultCurrency())) {
      throw bad("defaultCurrency must be a valid ISO-4217 currency code");
    }
  }

  static boolean isIsoCurrency(String code) {
    try {
      Currency.getInstance(code);
      return true;
    } catch (IllegalArgumentException e) {
      return false;
    }
  }

  static void apply(PreferencesPatch p, UserPreference t) {
    validate(p);
    if (p.language() != null) t.setLanguage(p.language());
    if (p.country() != null) t.setCountry(p.country());
    if (p.state() != null) t.setState(p.state().isBlank() ? null : p.state().trim());
    if (p.timezone() != null) t.setTimezone(p.timezone());
    if (p.dateFormat() != null) t.setDateFormat(p.dateFormat());
    if (p.timeFormat() != null) t.setTimeFormat(p.timeFormat());
    if (p.firstDayOfWeek() != null) t.setFirstDayOfWeek(p.firstDayOfWeek());
    if (p.defaultCurrency() != null) t.setDefaultCurrency(p.defaultCurrency());
    if (p.currencyDisplayStyle() != null) t.setCurrencyDisplayStyle(p.currencyDisplayStyle());
    if (p.decimalPrecision() != null) t.setDecimalPrecision(p.decimalPrecision());
    if (p.indianNumberGrouping() != null) t.setIndianNumberGrouping(p.indianNumberGrouping());
    if (p.financialYearStartMonth() != null) t.setFinancialYearStartMonth(p.financialYearStartMonth());
    if (p.monthlyReportingStartDay() != null) t.setMonthlyReportingStartDay(p.monthlyReportingStartDay());
    if (p.defaultTxDateRange() != null) t.setDefaultTxDateRange(p.defaultTxDateRange());
    if (p.defaultDashboardPeriod() != null) t.setDefaultDashboardPeriod(p.defaultDashboardPeriod());
    if (p.theme() != null) t.setTheme(p.theme());
    if (p.layoutDensity() != null) t.setLayoutDensity(p.layoutDensity());
    if (p.sidebarCollapsed() != null) t.setSidebarCollapsed(p.sidebarCollapsed());
    if (p.defaultLandingPage() != null) t.setDefaultLandingPage(p.defaultLandingPage());
    if (p.chartStyle() != null) t.setChartStyle(p.chartStyle());
    if (p.tableDensity() != null) t.setTableDensity(p.tableDensity());
    if (p.reducedMotion() != null) t.setReducedMotion(p.reducedMotion());
    if (p.highContrast() != null) t.setHighContrast(p.highContrast());
    t.setUpdatedAt(LocalDateTime.now().truncatedTo(ChronoUnit.MICROS));
  }

  /** Overwrites every preference field of {@code t} with the entity defaults; id and owner are kept. */
  static void resetToDefaults(UserPreference t) {
    UserPreference d = new UserPreference();
    t.setLanguage(d.getLanguage());
    t.setCountry(d.getCountry());
    t.setState(d.getState());
    t.setTimezone(d.getTimezone());
    t.setDateFormat(d.getDateFormat());
    t.setTimeFormat(d.getTimeFormat());
    t.setFirstDayOfWeek(d.getFirstDayOfWeek());
    t.setDefaultCurrency(d.getDefaultCurrency());
    t.setCurrencyDisplayStyle(d.getCurrencyDisplayStyle());
    t.setDecimalPrecision(d.getDecimalPrecision());
    t.setIndianNumberGrouping(d.isIndianNumberGrouping());
    t.setFinancialYearStartMonth(d.getFinancialYearStartMonth());
    t.setMonthlyReportingStartDay(d.getMonthlyReportingStartDay());
    t.setDefaultTxDateRange(d.getDefaultTxDateRange());
    t.setDefaultDashboardPeriod(d.getDefaultDashboardPeriod());
    t.setTheme(d.getTheme());
    t.setLayoutDensity(d.getLayoutDensity());
    t.setSidebarCollapsed(d.isSidebarCollapsed());
    t.setDefaultLandingPage(d.getDefaultLandingPage());
    t.setChartStyle(d.getChartStyle());
    t.setTableDensity(d.getTableDensity());
    t.setReducedMotion(d.isReducedMotion());
    t.setHighContrast(d.isHighContrast());
    t.setUpdatedAt(LocalDateTime.now().truncatedTo(ChronoUnit.MICROS));
  }

  private static ApiException bad(String message) {
    return new ApiException(HttpStatus.BAD_REQUEST, message);
  }
}
