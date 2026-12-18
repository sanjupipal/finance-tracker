package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "user_preferences")
public class UserPreference {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id = "DEFAULT";

    /** Owning user; NULL only for the legacy global DEFAULT row, which the application never reads. */
    @Column(name = "user_id", length = 36)
    private String userId;

    @Column(name = "language", length = 20, nullable = false)
    private String language = "en-IN";

    @Column(name = "country", length = 10, nullable = false)
    private String country = "IN";

    @Column(name = "state", length = 80)
    private String state;

    @Column(name = "timezone", length = 64, nullable = false)
    private String timezone = "Asia/Kolkata";

    @Column(name = "date_format", length = 20, nullable = false)
    private String dateFormat = "DD/MM/YYYY";

    @Column(name = "time_format", length = 10, nullable = false)
    private String timeFormat = "12H";

    @Column(name = "first_day_of_week", length = 15, nullable = false)
    private String firstDayOfWeek = "MONDAY";

    @Column(name = "default_currency", length = 3, nullable = false)
    private String defaultCurrency = "INR";

    @Column(name = "currency_display_style", length = 20, nullable = false)
    private String currencyDisplayStyle = "SYMBOL";

    @Column(name = "decimal_precision", nullable = false)
    private int decimalPrecision = 2;

    @Column(name = "indian_number_grouping", nullable = false)
    private boolean indianNumberGrouping = true;

    @Column(name = "financial_year_start_month", nullable = false)
    private int financialYearStartMonth = 4;

    @Column(name = "monthly_reporting_start_day", nullable = false)
    private int monthlyReportingStartDay = 1;

    @Column(name = "default_tx_date_range", length = 30, nullable = false)
    private String defaultTxDateRange = "30D";

    @Column(name = "default_dashboard_period", length = 30, nullable = false)
    private String defaultDashboardPeriod = "MONTH";

    @Column(name = "theme", length = 20, nullable = false)
    private String theme = "system";

    @Column(name = "layout_density", length = 20, nullable = false)
    private String layoutDensity = "comfortable";

    @Column(name = "sidebar_collapsed", nullable = false)
    private boolean sidebarCollapsed = false;

    @Column(name = "default_landing_page", length = 50, nullable = false)
    private String defaultLandingPage = "/";

    @Column(name = "chart_style", length = 20, nullable = false)
    private String chartStyle = "BAR";

    @Column(name = "table_density", length = 20, nullable = false)
    private String tableDensity = "COMFORTABLE";

    @Column(name = "reduced_motion", nullable = false)
    private boolean reducedMotion = false;

    @Column(name = "high_contrast", nullable = false)
    private boolean highContrast = false;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    /** Creates a fresh per-user row with a generated id and entity defaults. */
    public static UserPreference forUser(String userId) {
        UserPreference preference = new UserPreference();
        preference.id = UUID.randomUUID().toString();
        preference.userId = userId;
        return preference;
    }
}
