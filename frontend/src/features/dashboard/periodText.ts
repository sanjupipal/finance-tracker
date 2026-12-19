import { monthName, parseCalendarDate } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';
import type { DashboardOverview } from '../../types/domain';

/** Words for the period the server resolved. No figures are worked out here. */
export function describePeriod(period: DashboardOverview['period'], today: string = localDateISO()) {
  const start = parseCalendarDate(period.startDate);
  const monthly = period.type === 'MONTH' && start !== null;
  return {
    /** Still in progress, so it must not be compared with a complete period. */
    partial: period.endDate >= today,
    short: monthly ? monthName(start.getMonth()) : period.label,
    previous: monthly ? monthName((start.getMonth() + 11) % 12) : 'previous period',
  };
}

/** The server names a month `YYYY-MM`; people read "Dec 2026". Other labels are shown as sent. */
export function periodLabel(period: Pick<DashboardOverview['period'], 'label'>): string {
  const month = /^(\d{4})-(\d{2})$/.exec(period.label);
  return month ? `${monthName(Number(month[2]) - 1)} ${month[1]}` : period.label;
}
