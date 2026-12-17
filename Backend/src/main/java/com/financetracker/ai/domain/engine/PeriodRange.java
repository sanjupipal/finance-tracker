package com.financetracker.ai.domain.engine;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Resolves calendar and Indian Financial Year (April 1 - March 31) periods
 * into canonical half-open PostgreSQL timestamp bounds [startInclusive, endExclusive).
 */
public record PeriodRange(
        String periodType,
        String label,
        LocalDateTime startInclusive,
        LocalDateTime endExclusive) {

    public static final DateTimeFormatter SQL_DT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final Pattern FY_PATTERN =
            Pattern.compile("(?i)FY\\s*(\\d{2,4})(?:-(\\d{2,4}))?");
    private static final Pattern QUARTER_PATTERN =
            Pattern.compile("(?i)Q([1-4])(?:[-\\s]*(?:FY)?(\\d{2,4})(?:-(\\d{2,4}))?)?");

    public java.sql.Timestamp sqlStart() {
        return java.sql.Timestamp.valueOf(startInclusive);
    }

    public java.sql.Timestamp sqlEndExclusive() {
        return java.sql.Timestamp.valueOf(endExclusive);
    }

    public PeriodRange previous() {
        return switch (periodType) {
            case "DAY" -> new PeriodRange("DAY", "Previous Day",
                    startInclusive.minusDays(1), startInclusive);
            case "WEEK" -> new PeriodRange("WEEK", "Previous Week",
                    startInclusive.minusWeeks(1), startInclusive);
            case "QUARTER" -> new PeriodRange("QUARTER", "Previous Quarter",
                    startInclusive.minusMonths(3), startInclusive);
            case "FY" -> new PeriodRange("FY", "Previous FY",
                    startInclusive.minusYears(1), startInclusive);
            case "MONTH" -> new PeriodRange("MONTH",
                    YearMonth.from(startInclusive.minusMonths(1)).toString(),
                    startInclusive.minusMonths(1), startInclusive);
            default -> {
                long days = Math.max(1,
                        java.time.Duration.between(startInclusive, endExclusive).toDays());
                yield new PeriodRange("CUSTOM", "Previous Period",
                        startInclusive.minusDays(days), startInclusive);
            }
        };
    }

    public static PeriodRange resolve(
            String periodType, String value, String fromDate, String toDate) {
        String type = periodType == null || periodType.isBlank()
                ? "MONTH" : periodType.trim().toUpperCase(Locale.ROOT);
        LocalDate today = LocalDate.now();
        return switch (type) {
            case "DAY" -> {
                LocalDate d = parseDateOrDefault(value, today);
                yield new PeriodRange("DAY", d.toString(),
                        d.atStartOfDay(), d.plusDays(1).atStartOfDay());
            }
            case "WEEK" -> {
                LocalDate anchor = parseDateOrDefault(value, today);
                LocalDate mon = anchor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                yield new PeriodRange("WEEK", "Week of " + mon,
                        mon.atStartOfDay(), mon.plusWeeks(1).atStartOfDay());
            }
            case "QUARTER" -> resolveQuarter(value, today);
            case "FY" -> resolveFy(value, today);
            case "CUSTOM" -> {
                LocalDate from = parseDateOrDefault(fromDate, today.withDayOfMonth(1));
                LocalDate to = parseDateOrDefault(toDate, today);
                if (to.isBefore(from)) {
                    throw new IllegalArgumentException("toDate cannot precede fromDate");
                }
                yield new PeriodRange("CUSTOM", from + " to " + to,
                        from.atStartOfDay(), to.plusDays(1).atStartOfDay());
            }
            default -> {
                YearMonth ym = parseYearMonthOrDefault(value, YearMonth.from(today));
                yield new PeriodRange("MONTH", ym.toString(),
                        ym.atDay(1).atStartOfDay(), ym.plusMonths(1).atDay(1).atStartOfDay());
            }
        };
    }

    public static PeriodRange forYearMonth(String yearMonth) {
        return resolve("MONTH", yearMonth, null, null);
    }

    public static PeriodRange forIndianFy(LocalDate date) {
        int startYear = date.getMonthValue() >= 4 ? date.getYear() : date.getYear() - 1;
        LocalDate start = LocalDate.of(startYear, 4, 1);
        String label = String.format("FY %d-%02d", startYear, (startYear + 1) % 100);
        return new PeriodRange("FY", label,
                start.atStartOfDay(), start.plusYears(1).atStartOfDay());
    }

    private static PeriodRange resolveFy(String value, LocalDate fallbackDate) {
        if (value != null && !value.isBlank()) {
            Matcher m = FY_PATTERN.matcher(value.trim());
            if (m.find()) {
                int y = Integer.parseInt(m.group(1));
                int startYear;
                if (m.group(2) != null) {
                    startYear = y < 100 ? 2000 + y : y;
                } else {
                    startYear = (y < 100 ? 2000 + y : y) - 1;
                }
                LocalDate start = LocalDate.of(startYear, 4, 1);
                String label = String.format("FY %d-%02d", startYear, (startYear + 1) % 100);
                return new PeriodRange("FY", label,
                        start.atStartOfDay(), start.plusYears(1).atStartOfDay());
            }
        }
        return forIndianFy(fallbackDate);
    }

    private static PeriodRange resolveQuarter(String value, LocalDate fallbackDate) {
        int fyStartYear = fallbackDate.getMonthValue() >= 4
                ? fallbackDate.getYear() : fallbackDate.getYear() - 1;
        int currentQ = ((fallbackDate.getMonthValue() - 4 + 12) % 12) / 3 + 1;
        int q = currentQ;
        if (value != null && !value.isBlank()) {
            Matcher m = QUARTER_PATTERN.matcher(value.trim());
            if (m.find()) {
                q = Integer.parseInt(m.group(1));
                if (m.group(2) != null) {
                    int y = Integer.parseInt(m.group(2));
                    if (m.group(3) != null) {
                        fyStartYear = y < 100 ? 2000 + y : y;
                    } else {
                        fyStartYear = (y < 100 ? 2000 + y : y) - 1;
                    }
                }
            }
        }
        LocalDate fyStart = LocalDate.of(fyStartYear, 4, 1);
        LocalDate qStart = fyStart.plusMonths((long) (q - 1) * 3);
        String label = String.format("Q%d FY %d-%02d", q, fyStartYear, (fyStartYear + 1) % 100);
        return new PeriodRange("QUARTER", label,
                qStart.atStartOfDay(), qStart.plusMonths(3).atStartOfDay());
    }

    private static LocalDate parseDateOrDefault(String value, LocalDate fallback) {
        if (value == null || value.isBlank()) return fallback;
        return LocalDate.parse(value.trim().substring(0, Math.min(10, value.trim().length())));
    }

    private static YearMonth parseYearMonthOrDefault(String value, YearMonth fallback) {
        if (value == null || value.isBlank()) return fallback;
        return YearMonth.parse(value.trim().substring(0, Math.min(7, value.trim().length())));
    }
}
