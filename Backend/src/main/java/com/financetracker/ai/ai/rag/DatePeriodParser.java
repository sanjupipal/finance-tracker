package com.financetracker.ai.ai.rag;

import com.financetracker.ai.domain.engine.PeriodRange;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Resolves natural-language timeframes (today, this/last month, last N months,
 * Q1-Q4, Indian FY Apr-Mar, YYYY-MM) with safe fallback to conversation filter state.
 */
@Component
public class DatePeriodParser {

    private static final Pattern YM_PATTERN = Pattern.compile("(20\\d{2})-(0[1-9]|1[0-2])");
    private static final Pattern LAST_N_MONTHS = Pattern.compile("(?i)last\\s+(\\d+)\\s+months?");
    private static final Pattern LAST_N_DAYS = Pattern.compile("(?i)(?:last|past|next)\\s+(\\d+)\\s+days?");
    private static final Pattern FY_PATTERN = Pattern.compile("(?i)\\bFY\\s*(\\d{2,4})(?:-(\\d{2,4}))?\\b");
    private static final Pattern QUARTER_PATTERN = Pattern.compile("(?i)\\bQ([1-4])(?:\\s*(?:FY)?\\s*(\\d{2,4}))?\\b");
    private static final String[] MONTH_NAMES = {
        "january", "february", "march", "april", "may", "june",
        "july", "august", "september", "october", "november", "december"
    };

    public record ParsedPeriod(PeriodRange range, boolean explicitInQuestion, int trailingMonths) {}

    public ParsedPeriod parse(String question, ConversationFilterState previousState) {
        String q = question != null ? question.trim() : "";
        String lower = q.toLowerCase(Locale.ROOT);
        LocalDate today = LocalDate.now();

        Matcher ym = YM_PATTERN.matcher(q);
        if (ym.find()) {
            return new ParsedPeriod(PeriodRange.forYearMonth(ym.group(0)), true, 1);
        }
        Matcher fy = FY_PATTERN.matcher(q);
        if (fy.find()) {
            return new ParsedPeriod(PeriodRange.resolve("FY", fy.group(0), null, null), true, 12);
        }
        if (lower.contains("financial year") || lower.contains("this year") || lower.contains("fy")) {
            return new ParsedPeriod(PeriodRange.forIndianFy(today), true, 12);
        }
        Matcher qm = QUARTER_PATTERN.matcher(q);
        if (qm.find()) {
            return new ParsedPeriod(PeriodRange.resolve("QUARTER", qm.group(0), null, null), true, 3);
        }
        Matcher lm = LAST_N_MONTHS.matcher(q);
        if (lm.find()) {
            int n = Math.max(1, Math.min(24, Integer.parseInt(lm.group(1))));
            LocalDate start = YearMonth.from(today).minusMonths(n - 1).atDay(1);
            return new ParsedPeriod(new PeriodRange("CUSTOM", "Last " + n + " months",
                    start.atStartOfDay(), today.plusDays(1).atStartOfDay()), true, n);
        }
        Matcher ld = LAST_N_DAYS.matcher(q);
        if (ld.find() && !lower.contains("next ")) {
            int n = Math.max(1, Math.min(365, Integer.parseInt(ld.group(1))));
            return new ParsedPeriod(new PeriodRange("CUSTOM", "Last " + n + " days",
                    today.minusDays(n - 1).atStartOfDay(), today.plusDays(1).atStartOfDay()), true, 1);
        }
        if (lower.contains("last month") || lower.contains("previous month")) {
            YearMonth prev = YearMonth.from(today).minusMonths(1);
            return new ParsedPeriod(PeriodRange.forYearMonth(prev.toString()), true, 1);
        }
        if (lower.contains("month before") || lower.contains("prior month")) {
            YearMonth prev2 = YearMonth.from(today).minusMonths(2);
            return new ParsedPeriod(PeriodRange.forYearMonth(prev2.toString()), true, 1);
        }
        if (lower.contains("this month") || lower.contains("current month") || lower.contains("month ends")) {
            return new ParsedPeriod(PeriodRange.forYearMonth(YearMonth.from(today).toString()), true, 1);
        }
        if (lower.contains("this week")) {
            return new ParsedPeriod(PeriodRange.resolve("WEEK", today.toString(), null, null), true, 1);
        }
        if (lower.contains("today")) {
            return new ParsedPeriod(PeriodRange.resolve("DAY", today.toString(), null, null), true, 1);
        }
        for (int i = 0; i < MONTH_NAMES.length; i++) {
            if (lower.contains(MONTH_NAMES[i])) {
                int monthNum = i + 1;
                int year = monthNum > today.getMonthValue() ? today.getYear() - 1 : today.getYear();
                YearMonth target = YearMonth.of(year, monthNum);
                return new ParsedPeriod(PeriodRange.forYearMonth(target.toString()), true, 1);
            }
        }

        if (previousState != null && previousState.startDate() != null && previousState.endDate() != null) {
            PeriodRange inherited = PeriodRange.resolve(
                    "CUSTOM", null, previousState.startDate(), previousState.endDate());
            return new ParsedPeriod(new PeriodRange(
                    previousState.periodType() != null ? previousState.periodType() : "CUSTOM",
                    previousState.periodLabel() != null ? previousState.periodLabel() : inherited.label(),
                    inherited.startInclusive(), inherited.endExclusive()), false, 1);
        }

        return new ParsedPeriod(PeriodRange.forYearMonth(YearMonth.from(today).toString()), false, 1);
    }
}
