import { getFormatPreferences } from '../../utils/format';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A date or wall-clock date-time with no zone, as the API sends `txDate` and due dates. */
const ZONELESS = /^(\d{4})-(\d{2})-(\d{2})([ T][\d:.]+)?$/;

/**
 * Parses a value to the calendar day the user means. Zoneless values keep their written day
 * (`new Date('2026-12-17')` would be UTC midnight); zoned instants use the local day.
 */
export function parseCalendarDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const match = ZONELESS.exec(value);
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function monthName(monthIndex: number): string {
  return MONTHS[monthIndex] ?? '';
}

/** "17 Dec" in the current year, otherwise "17 Dec 2025", ordered by the date-format preference. */
export function formatShortDate(value: string | Date | null | undefined, now: Date = new Date()): string {
  const date = parseCalendarDate(value);
  if (!date) return '\u2014';
  const day = date.getDate();
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();
  const sameYear = year === now.getFullYear();
  const { dateFormat } = getFormatPreferences();
  if (dateFormat === 'YYYY-MM-DD') {
    return `${year}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  if (dateFormat === 'MM/DD/YYYY') return sameYear ? `${month} ${day}` : `${month} ${day}, ${year}`;
  return sameYear ? `${day} ${month}` : `${day} ${month} ${year}`;
}

/** Only for a server-provided `daysUntilDue`; the client does not work out due dates. */
export function formatDaysUntilDue(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days > 1) return `in ${days} days`;
  return days === -1 ? '1 day overdue' : `${-days} days overdue`;
}
