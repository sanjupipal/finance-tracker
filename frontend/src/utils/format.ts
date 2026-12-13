export interface FormatConfig {
  currency: string;
  currencyDisplayStyle: string;
  decimalPrecision: number;
  indianNumberGrouping: boolean;
  dateFormat: string;
}

const formatConfig: FormatConfig = {
  currency: 'INR',
  currencyDisplayStyle: 'SYMBOL',
  decimalPrecision: 2,
  indianNumberGrouping: true,
  dateFormat: 'DD/MM/YYYY',
};

export function applyFormatPreferences(next: Partial<FormatConfig>): void {
  Object.assign(formatConfig, next);
}

export function getFormatPreferences(): FormatConfig {
  return { ...formatConfig };
}

export function formatINR(value: number | null | undefined, digits?: number): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const precision = digits ?? formatConfig.decimalPrecision ?? 2;
  const locale = formatConfig.indianNumberGrouping ? 'en-IN' : 'en-US';
  const formatted = value.toLocaleString(locale, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
  const cur = formatConfig.currency || 'INR';
  if (formatConfig.currencyDisplayStyle === 'CODE') {
    return `${cur} ${formatted}`;
  }
  const symbol = cur === 'USD' ? '$' : cur === 'EUR' ? '€' : cur === 'GBP' ? '£' : '₹';
  return `${symbol}${formatted}`;
}

export function formatUserDate(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return '—';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  if (formatConfig.dateFormat === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  if (formatConfig.dateFormat === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  return `${dd}/${mm}/${yyyy}`;
}

export function currentIndianFY(date = new Date(), startMonth = 4): string {
  const year = date.getFullYear();
  const startYear = date.getMonth() + 1 >= startMonth ? year : year - 1;
  return `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}
