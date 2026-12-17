package com.financetracker.ai.ingestion.normalize;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.format.ResolverStyle;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Strict multi-format date parser supporting Indian/EU/US/ISO/SWIFT/OFX dates,
 * yearless statement dates across Dec-Jan boundaries, column format voting, and OCR repair.
 */
public final class FinancialDateParser {

    public static final DateTimeFormatter SQLITE_TS = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final Pattern LEADING_DATE = Pattern.compile(
            "^(?:\\d{1,4}[/.-](?:\\d{1,2}|[A-Za-z]{3})[/.-]\\d{1,4}|\\d{1,2}\\s+[A-Za-z]{3}(?:\\s+\\d{2,4})?|[A-Za-z]{3}\\s+\\d{1,2}(?:,?\\s+\\d{2,4})?)\\b.*");

    private static final DateTimeFormatter[] COMMON_UNAMBIGUOUS = {
        strict("uuuu-MM-dd HH:mm:ss"),
        strict("uuuu-MM-dd'T'HH:mm:ss"),
        strict("uuuu-MM-dd"),
        strict("uuuu/MM/dd"),
        strict("dd-MMM-uuuu"),
        strict("dd MMM uuuu"),
        strict("dd/MMM/uuuu"),
        strict("dd-MMM-uu"),
        strict("dd MMM uu"),
        strict("dd/MMM/uu"),
        strict("MMM dd, uuuu"),
        strict("MMM dd uuuu")
    };

    private static final DateTimeFormatter[] DAY_FIRST_SLASH = {
        strict("dd/MM/uuuu"), strict("d/M/uuuu"), strict("dd-MM-uuuu"),
        strict("d-M-uuuu"), strict("dd.MM.uuuu"), strict("d.M.uuuu"),
        strict("dd/MM/uu"), strict("dd-MM-uu"), strict("dd.MM.uu")
    };

    private static final DateTimeFormatter[] MONTH_FIRST_SLASH = {
        strict("MM/dd/uuuu"), strict("M/d/uuuu"), strict("MM-dd-uuuu"),
        strict("M-d/uuuu"), strict("MM.dd.uuuu"), strict("M.d.uuuu"),
        strict("MM/dd/uu"), strict("MM-dd-uu"), strict("MM.dd.uu")
    };

    private static final Pattern PERIOD_RANGE = Pattern.compile(
            "(?is)(?:period|from|between)\\s*[:\\s-]*(\\d{1,2}[\\s/.-](?:\\d{1,2}|[A-Za-z]{3})[\\s/.-]\\d{2,4})\\s*(?:to|-|through)\\s*(\\d{1,2}[\\s/.-](?:\\d{1,2}|[A-Za-z]{3})[\\s/.-]\\d{2,4})");
    private static final Pattern SLASH_TWO_NUMS = Pattern.compile(
            "^(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{2,4})$");
    private static final Pattern YEARLESS_NAME = Pattern.compile(
            "(?i)^(\\d{1,2})[\\s/-]([A-Za-z]{3,9})$");
    private static final Pattern YEARLESS_REV = Pattern.compile(
            "(?i)^([A-Za-z]{3,9})[\\s/-](\\d{1,2})$");
    private static final Pattern YEARLESS_NUM = Pattern.compile("^(\\d{1,2})[/.-](\\d{1,2})$");

    private FinancialDateParser() {}

    public static boolean startsWithDateToken(String raw) {
        return raw != null && LEADING_DATE.matcher(raw.trim()).matches();
    }

    /** Votes across sample tokens to detect whether dd/MM or MM/dd is used consistently. */
    public static boolean inferDayFirst(List<String> samples, boolean defaultDayFirst) {
        int dfEvidence = 0;
        int mfEvidence = 0;
        if (samples == null) return defaultDayFirst;
        for (String s : samples) {
            if (s == null) continue;
            Matcher m = SLASH_TWO_NUMS.matcher(s.trim());
            if (!m.matches()) continue;
            int a = Integer.parseInt(m.group(1));
            int b = Integer.parseInt(m.group(2));
            if (a > 12 && b <= 12) dfEvidence++;
            else if (b > 12 && a <= 12) mfEvidence++;
        }
        if (dfEvidence > mfEvidence) return true;
        if (mfEvidence > dfEvidence) return false;
        return defaultDayFirst;
    }

    public static LocalDate[] extractPeriodRange(String text, boolean dayFirst) {
        if (text == null || text.isBlank()) return null;
        Matcher m = PERIOD_RANGE.matcher(text.substring(0, Math.min(3000, text.length())));
        if (m.find()) {
            LocalDate start = parseLocalDate(m.group(1), dayFirst, null, null, false);
            LocalDate end = parseLocalDate(m.group(2), dayFirst, null, null, false);
            if (start != null && end != null && !end.isBefore(start)) {
                return new LocalDate[]{start, end};
            }
        }
        return null;
    }

    public static LocalDateTime parseDateTime(
            String raw, boolean dayFirst, LocalDate periodStart, LocalDate periodEnd, boolean allowOcrRepair) {
        if (raw == null || raw.isBlank()) return null;
        String clean = stripIsoAndOfxZones(raw.trim().replaceAll("\\s+", " "));
        // Full timestamp match first
        for (int i = 0; i < 2; i++) {
            try {
                return LocalDateTime.parse(clean.length() > 19 ? clean.substring(0, 19) : clean, COMMON_UNAMBIGUOUS[i]);
            } catch (Exception ignored) { /* next */ }
        }
        LocalDate d = parseLocalDate(clean, dayFirst, periodStart, periodEnd, allowOcrRepair);
        return d != null ? d.atTime(12, 0) : null;
    }

    public static LocalDate parseLocalDate(
            String raw, boolean dayFirst, LocalDate periodStart, LocalDate periodEnd, boolean allowOcrRepair) {
        if (raw == null || raw.isBlank()) return null;
        String t = stripIsoAndOfxZones(raw.trim().replaceAll("\\s+", " "));
        if (t.matches("^\\d{8}(\\d{6})?$")) {
            try {
                return LocalDate.parse(t.substring(0, 8), strict("uuuuMMdd"));
            } catch (Exception ignored) { /* fall through */ }
        }
        LocalDate direct = tryStandardFormats(t, dayFirst);
        if (direct != null) return direct;

        LocalDate yearless = tryYearless(t, dayFirst, periodStart, periodEnd);
        if (yearless != null) return yearless;

        if (allowOcrRepair) {
            String repaired = repairOcrDate(t);
            if (!repaired.equals(t)) {
                LocalDate repDirect = tryStandardFormats(repaired, dayFirst);
                return repDirect != null ? repDirect : tryYearless(repaired, dayFirst, periodStart, periodEnd);
            }
        }
        return null;
    }

    private static String stripIsoAndOfxZones(String s) {
        String out = s.replaceAll("\\[[^\\]]+\\]$", "").trim();
        if (out.matches("^\\d{14}\\.\\d+$")) return out.substring(0, 14);
        if (out.matches("^\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})$")) {
            return out.substring(0, 19).replace(' ', 'T');
        }
        return out;
    }

    private static LocalDate tryStandardFormats(String text, boolean dayFirst) {
        String trimmed = text.length() > 10 && text.charAt(10) == ' ' && Character.isDigit(text.charAt(0))
                && text.substring(0, 10).matches("\\d{4}-\\d{2}-\\d{2}")
                ? text.substring(0, 10) : text;
        for (DateTimeFormatter fmt : COMMON_UNAMBIGUOUS) {
            try {
                return LocalDate.parse(trimmed, fmt);
            } catch (Exception ignored) { /* next */ }
        }
        DateTimeFormatter[] primary = dayFirst ? DAY_FIRST_SLASH : MONTH_FIRST_SLASH;
        for (DateTimeFormatter fmt : primary) {
            try {
                return LocalDate.parse(trimmed, fmt);
            } catch (Exception ignored) { /* next */ }
        }
        DateTimeFormatter[] secondary = dayFirst ? MONTH_FIRST_SLASH : DAY_FIRST_SLASH;
        for (DateTimeFormatter fmt : secondary) {
            try {
                Matcher m = SLASH_TWO_NUMS.matcher(trimmed);
                if (m.matches()) {
                    int first = Integer.parseInt(m.group(1));
                    int second = Integer.parseInt(m.group(2));
                    if ((dayFirst && first <= 12 && second > 12) || (!dayFirst && second <= 12 && first > 12)) {
                        return LocalDate.parse(trimmed, fmt);
                    }
                }
            } catch (Exception ignored) { /* next */ }
        }
        return null;
    }

    private static LocalDate tryYearless(String text, boolean dayFirst, LocalDate start, LocalDate end) {
        int anchorYear = end != null ? end.getYear()
                : (start != null ? start.getYear() : LocalDate.now().getYear());
        Matcher m1 = YEARLESS_NAME.matcher(text);
        if (m1.matches()) {
            return resolveYearBoundary(m1.group(1) + " " + m1.group(2), "d MMM uuuu", anchorYear, start, end);
        }
        Matcher m2 = YEARLESS_REV.matcher(text);
        if (m2.matches()) {
            return resolveYearBoundary(m2.group(1) + " " + m2.group(2), "MMM d uuuu", anchorYear, start, end);
        }
        Matcher m3 = YEARLESS_NUM.matcher(text);
        if (m3.matches()) {
            String pat = dayFirst ? "d/M/uuuu" : "M/d/uuuu";
            return resolveYearBoundary(m3.group(1) + "/" + m3.group(2), pat, anchorYear, start, end);
        }
        return null;
    }

    private static LocalDate resolveYearBoundary(
            String base, String pattern, int anchorYear, LocalDate start, LocalDate end) {
        DateTimeFormatter fmt = strict(pattern);
        for (int yr : new int[]{anchorYear, anchorYear - 1, anchorYear + 1}) {
            try {
                LocalDate cand = LocalDate.parse(base + (pattern.contains("/") ? "/" : " ") + yr, fmt);
                if (start == null || end == null || (!cand.isBefore(start.minusDays(2)) && !cand.isAfter(end.plusDays(2)))) {
                    return cand;
                }
            } catch (Exception ignored) { /* next */ }
        }
        try {
            return LocalDate.parse(base + (pattern.contains("/") ? "/" : " ") + anchorYear, fmt);
        } catch (Exception e) {
            return null;
        }
    }

    private static String repairOcrDate(String text) {
        if (text.contains(" ")) {
            String[] toks = text.split("\\s+");
            if (toks.length >= 2) {
                toks[0] = repairNumericToken(toks[0]);
                if (toks.length >= 3) toks[2] = repairNumericToken(toks[2]);
                return String.join(" ", toks);
            }
        }
        String[] parts = text.split("([/.-])");
        if (parts.length != 3) return text;
        char sep = text.indexOf('/') >= 0 ? '/' : (text.indexOf('-') >= 0 ? '-' : '.');
        return repairNumericToken(parts[0]) + sep + repairNumericToken(parts[1]) + sep + repairNumericToken(parts[2]);
    }

    private static String repairNumericToken(String tok) {
        return tok.replace('O', '0').replace('o', '0')
                .replace('l', '1').replace('I', '1')
                .replace('S', '5').replace('s', '5');
    }

    private static DateTimeFormatter strict(String pattern) {
        return new DateTimeFormatterBuilder()
                .parseCaseInsensitive()
                .appendPattern(pattern)
                .toFormatter(Locale.ENGLISH)
                .withResolverStyle(ResolverStyle.STRICT);
    }
}
