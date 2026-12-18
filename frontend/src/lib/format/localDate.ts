/**
 * The local calendar date as `YYYY-MM-DD`. `toISOString()` gives the UTC date, which is
 * yesterday between 00:00 and 05:30 IST.
 */
export function localDateISO(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
