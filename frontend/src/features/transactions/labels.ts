import { labelFor } from '../../components/ui/StatusPill';
import { formatShortDate } from '../../lib/format/date';

const ACRONYMS = /\b(pdf|csv|tsv|sms|ocr|upi|emi|otp|xls|xlsx|ofx|qfx|xml|ai|atm)\b/gi;

/** A readable label for any API enum, so raw values are never printed. */
export function codeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return labelFor(value).replace(ACRONYMS, (word) => word.toUpperCase());
}

export function sourceLabel(source: string | null | undefined): string {
  return codeLabel(source || 'MANUAL');
}

/** "13 Dec, 10:00 am" for the timestamps the mailbox and import APIs send. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Never';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return `${formatShortDate(date)}, ${date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
}
