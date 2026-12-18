// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { formatAmount, kindForType } from '../../src/lib/format/amount';
import { formatDaysUntilDue, formatShortDate } from '../../src/lib/format/date';
import { localDateISO } from '../../src/lib/format/localDate';
import { Amount } from '../../src/components/ui/Amount';
import { DateText } from '../../src/components/ui/DateText';
import { applyFormatPreferences } from '../../src/utils/format';
import { cleanup, renderWithProviders, installBackend } from '../security/helpers';

const originalTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Asia/Kolkata';
});
afterAll(() => {
  process.env.TZ = originalTz;
});
afterEach(async () => {
  applyFormatPreferences({ currency: 'INR', currencyDisplayStyle: 'SYMBOL', decimalPrecision: 2, indianNumberGrouping: true, dateFormat: 'DD/MM/YYYY' });
  await cleanup();
});

const NB = '\u00a0';

describe('amounts', () => {
  it('uses crore grouping and whole rupees in summaries', () => {
    expect(formatAmount(12345678)).toBe('₹1,23,45,678');
    expect(formatAmount(1849.5)).toBe('₹1,850');
  });

  it('shows paise when asked, following the precision preference', () => {
    expect(formatAmount(1849.5, { precision: 'paise' })).toBe('₹1,849.50');
    applyFormatPreferences({ decimalPrecision: 0 });
    expect(formatAmount(1849.4, { precision: 'paise' })).toBe('₹1,849');
  });

  it('writes outflow with U+2212, inflow with "+", and nothing for a rounded zero', () => {
    expect(formatAmount(7900, { kind: 'outflow' })).toBe(`\u2212${NB}₹7,900`);
    expect(formatAmount(185000, { kind: 'inflow' })).toBe(`+${NB}₹1,85,000`);
    expect(formatAmount(-500)).toBe('\u2212₹500');
    expect(formatAmount(-0.2)).toBe('₹0');
    expect(formatAmount(0, { kind: 'outflow' })).toBe('₹0');
    expect(formatAmount(null)).toBe('—');
  });

  it('abbreviates to lakh and crore only when compact', () => {
    expect(formatAmount(12000000, { compact: true })).toBe(`₹1.2${NB}Cr`);
    expect(formatAmount(340000, { compact: true })).toBe(`₹3.4${NB}L`);
    expect(formatAmount(9999999, { compact: true })).toBe(`₹1${NB}Cr`);
    expect(formatAmount(12000, { compact: true })).toBe('₹12K');
  });

  it('respects the currency display preference', () => {
    applyFormatPreferences({ currency: 'USD', currencyDisplayStyle: 'CODE', indianNumberGrouping: false });
    expect(formatAmount(1234567)).toBe('USD 1,234,567');
  });

  it('maps transaction types to the money rules', () => {
    expect(['INCOME', 'REFUND', 'EXPENSE', 'TRANSFER', 'INVESTMENT'].map(kindForType)).toEqual([
      'inflow', 'inflow', 'outflow', 'neutral', 'neutral',
    ]);
  });

  it('renders with a non-wrapping, tabular class and the rule colour', async () => {
    installBackend();
    const { container } = await renderWithProviders(
      <>
        <Amount value={10} kind="inflow" />
        <Amount value={-10} tone="negative" />
      </>,
    );
    const [inflow, deficit] = Array.from(container.querySelectorAll('span.num'));
    expect(inflow.className).toBe('num amount-inflow');
    expect(deficit.className).toBe('num text-negative');
  });
});

describe('dates', () => {
  const now = new Date(2026, 11, 18);

  it('keeps the written day for zoneless values', () => {
    expect(formatShortDate('2026-12-17', now)).toBe('17 Dec');
    expect(formatShortDate('2026-12-10 23:59:00', now)).toBe('10 Dec');
    expect(formatShortDate('2025-12-17T00:00:00', now)).toBe('17 Dec 2025');
  });

  it('IST midnight: an instant late on 31 Dec UTC is 1 Jan in India', () => {
    expect(formatShortDate('2026-12-31T18:30:00Z', now)).toBe('1 Jan 2027');
    expect(localDateISO(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01');
    // 00:15 IST is still the previous day in UTC, which toISOString() would report.
    const justAfterMidnight = new Date(2026, 11, 18, 0, 15);
    expect(justAfterMidnight.toISOString().slice(0, 10)).toBe('2026-12-17');
    expect(localDateISO(justAfterMidnight)).toBe('2026-12-18');
  });

  it('follows the date-format preference', () => {
    applyFormatPreferences({ dateFormat: 'MM/DD/YYYY' });
    expect(formatShortDate('2025-12-17', now)).toBe('Dec 17, 2025');
    applyFormatPreferences({ dateFormat: 'YYYY-MM-DD' });
    expect(formatShortDate('2026-12-17', now)).toBe('2026-12-17');
  });

  it('wraps the value in <time> and adds a relative phrase only when the API gave the days', async () => {
    installBackend();
    const { container } = await renderWithProviders(<DateText value="2020-12-24" daysUntilDue={4} />);
    expect(container.querySelector('time')?.getAttribute('dateTime')).toBe('2020-12-24');
    expect(container.textContent).toBe('24 Dec 2020 · in 4 days');
    expect([0, 1, -1, -3].map(formatDaysUntilDue)).toEqual(['today', 'tomorrow', '1 day overdue', '3 days overdue']);
  });
});
