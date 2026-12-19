import { formatINR, getFormatPreferences } from '../../utils/format';

/** How a money value is presented (DESIGN_SYSTEM.md section 1, semantic money rules). */
export type AmountKind = 'inflow' | 'outflow' | 'neutral' | 'liability';

/**
 * `auto` is whole rupees (summaries). `paise` is exact (ledger, tables and forms): the user's decimal
 * precision, left off when the value has no paise (DESIGN_SYSTEM.md section 1).
 */
export type AmountPrecision = 'auto' | 'paise';

export interface AmountOptions {
  kind?: AmountKind;
  precision?: AmountPrecision;
  /** Lakh/crore abbreviation. Charts only. */
  compact?: boolean;
}

const MINUS = '\u2212';
const NBSP = '\u00a0';

export function kindForType(type: string): AmountKind {
  if (type === 'INCOME' || type === 'REFUND') return 'inflow';
  if (type === 'EXPENSE') return 'outflow';
  return 'neutral';
}

function compactNumber(abs: number): string {
  const prefix = formatINR(0, 0).slice(0, -1);
  if (!getFormatPreferences().indianNumberGrouping) {
    return prefix + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(abs);
  }
  const oneDecimal = (n: number) => Math.round(n * 10) / 10;
  if (oneDecimal(abs / 1e5) >= 100) return `${prefix}${oneDecimal(abs / 1e7)}${NBSP}Cr`;
  if (oneDecimal(abs / 1e3) >= 100) return `${prefix}${oneDecimal(abs / 1e5)}${NBSP}L`;
  if (Math.round(abs) >= 1000) return `${prefix}${oneDecimal(abs / 1e3)}K`;
  return `${prefix}${Math.round(abs)}`;
}

/** Formats only: callers pass figures computed by the backend. */
export function formatAmount(value: number | null | undefined, options: AmountOptions = {}): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '\u2014';
  const { kind, precision = 'auto', compact = false } = options;
  const abs = Math.abs(value);
  const exact = precision === 'paise' ? (getFormatPreferences().decimalPrecision ?? 2) : 0;
  const digits = Number(abs.toFixed(exact)) % 1 === 0 ? 0 : exact;
  const text = compact ? compactNumber(abs) : formatINR(abs, digits);
  if (Number(abs.toFixed(compact ? 0 : digits)) === 0) return text;
  if (kind === 'inflow') return `+${NBSP}${text}`;
  if (kind === 'outflow') return `${MINUS}${NBSP}${text}`;
  return value < 0 ? `${MINUS}${text}` : text;
}
