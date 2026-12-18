import { formatDaysUntilDue, formatShortDate, parseCalendarDate } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';

export function DateText({
  value,
  daysUntilDue,
}: {
  value: string | Date | null | undefined;
  /** Adds a relative phrase. Only pass the figure the API provides. */
  daysUntilDue?: number;
}) {
  const date = parseCalendarDate(value);
  if (!date) return <span>{'\u2014'}</span>;
  return (
    <>
      <time dateTime={localDateISO(date)}>{formatShortDate(date)}</time>
      {daysUntilDue === undefined ? null : ` \u00b7 ${formatDaysUntilDue(daysUntilDue)}`}
    </>
  );
}
