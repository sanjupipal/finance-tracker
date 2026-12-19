import type { PreferencesDto, PreferencesPatch } from '../../services/api/me';

/** Allowed values and validation for personal preferences; mirrors the server contract (never clamps). */

export interface Option {
  readonly value: string;
  readonly label: string;
}

const opt = (value: string, label: string): Option => ({ value, label });

export const THEME_OPTIONS = [opt('system', 'System default'), opt('light', 'Light'), opt('dark', 'Dark')];
export const DENSITY_OPTIONS = [opt('comfortable', 'Comfortable'), opt('compact', 'Compact')];
export const LANDING_OPTIONS = [
  opt('/', 'Overview'),
  opt('/transactions', 'Transactions'),
  opt('/planning', 'Planning'),
  opt('/insights', 'Insights'),
  opt('/wealth', 'Wealth'),
  opt('/settings', 'Settings'),
];
export const CHART_OPTIONS = [opt('BAR', 'Bar chart'), opt('LINE', 'Line chart'), opt('AREA', 'Area chart')];
export const COUNTRY_OPTIONS = [
  opt('IN', 'India (IN)'),
  opt('US', 'United States (US)'),
  opt('GB', 'United Kingdom (GB)'),
  opt('SG', 'Singapore (SG)'),
  opt('AE', 'United Arab Emirates (AE)'),
  opt('AU', 'Australia (AU)'),
  opt('CA', 'Canada (CA)'),
];
export const LANGUAGE_OPTIONS = [opt('en-IN', 'English (India)'), opt('en-US', 'English (US)'), opt('en-GB', 'English (UK)')];
export const TIMEZONE_OPTIONS = [
  opt('Asia/Kolkata', 'Asia/Kolkata (IST)'),
  opt('UTC', 'UTC'),
  opt('Asia/Dubai', 'Asia/Dubai'),
  opt('Asia/Singapore', 'Asia/Singapore'),
  opt('Europe/London', 'Europe/London'),
  opt('America/New_York', 'America/New_York'),
  opt('America/Los_Angeles', 'America/Los_Angeles'),
  opt('Australia/Sydney', 'Australia/Sydney'),
];
export const DATE_FORMAT_OPTIONS = [
  opt('DD/MM/YYYY', 'DD/MM/YYYY (Indian)'),
  opt('YYYY-MM-DD', 'YYYY-MM-DD (ISO)'),
  opt('MM/DD/YYYY', 'MM/DD/YYYY (US)'),
];
export const TIME_FORMAT_OPTIONS = [opt('12H', '12-hour'), opt('24H', '24-hour')];
export const FIRST_DAY_OPTIONS = [opt('MONDAY', 'Monday'), opt('SUNDAY', 'Sunday'), opt('SATURDAY', 'Saturday')];
export const CURRENCY_OPTIONS = [
  opt('INR', 'INR (₹)'),
  opt('USD', 'USD ($)'),
  opt('EUR', 'EUR (€)'),
  opt('GBP', 'GBP (£)'),
  opt('AED', 'AED'),
  opt('AUD', 'AUD'),
  opt('CAD', 'CAD'),
  opt('SGD', 'SGD'),
];
export const CURRENCY_STYLE_OPTIONS = [opt('SYMBOL', 'Symbol (₹1,25,000)'), opt('CODE', 'ISO Code (INR 1,25,000)')];
export const PRECISION_OPTIONS = ['0', '1', '2', '3', '4'].map((n) => opt(n, `${n} decimals`));
export const FY_MONTH_OPTIONS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
].map((name, index) => opt(String(index + 1), index === 3 ? 'April (Indian FY)' : name));
export const TX_RANGE_OPTIONS = [
  opt('30D', 'Last 30 days'),
  opt('MONTH', 'Current month'),
  opt('90D', 'Last 90 days'),
  opt('FY', 'Current financial year'),
];
export const DASHBOARD_PERIOD_OPTIONS = [
  opt('MONTH', 'Current month'),
  opt('QUARTER', 'Current quarter'),
  opt('YEAR', 'Current year'),
  opt('FY', 'Current financial year'),
  opt('30D', 'Last 30 days'),
  opt('90D', 'Last 90 days'),
];
export const TABLE_DENSITY_OPTIONS = [opt('COMFORTABLE', 'Comfortable'), opt('COMPACT', 'Compact')];

/** The saved value is always selectable, even if it is outside the curated list. */
export function withCurrent(options: readonly Option[], current: string | null | undefined): readonly Option[] {
  if (!current || options.some((o) => o.value === current)) return options;
  return [...options, opt(current, current)];
}

export const REPORTING_DAY_MIN = 1;
export const REPORTING_DAY_MAX = 28;
export const STATE_MAX_LENGTH = 80;

export type PreferenceErrors = Partial<Record<keyof PreferencesPatch, string>>;

const oneOf = (options: readonly Option[], value: string) => options.some((o) => o.value === value);

/** Validates a full preferences object; returns field → message (empty when valid). */
export function validatePreferences(values: PreferencesPatch): PreferenceErrors {
  const errors: PreferenceErrors = {};
  const enumerated: ReadonlyArray<[keyof PreferencesPatch, readonly Option[], string]> = [
    ['theme', THEME_OPTIONS, 'Theme must be system, light or dark.'],
    ['layoutDensity', DENSITY_OPTIONS, 'Layout density must be comfortable or compact.'],
    ['dateFormat', DATE_FORMAT_OPTIONS, 'Choose a supported date format.'],
    ['timeFormat', TIME_FORMAT_OPTIONS, 'Time format must be 12H or 24H.'],
    ['firstDayOfWeek', FIRST_DAY_OPTIONS, 'First day must be Monday, Sunday or Saturday.'],
    ['currencyDisplayStyle', CURRENCY_STYLE_OPTIONS, 'Currency display must be symbol or code.'],
    ['defaultTxDateRange', TX_RANGE_OPTIONS, 'Choose a supported default range.'],
    ['defaultDashboardPeriod', DASHBOARD_PERIOD_OPTIONS, 'Choose a supported dashboard period.'],
    ['chartStyle', CHART_OPTIONS, 'Chart style must be bar, line or area.'],
    ['tableDensity', TABLE_DENSITY_OPTIONS, 'Table density must be comfortable or compact.'],
  ];
  for (const [key, options, message] of enumerated) {
    const value = values[key];
    if (value !== undefined && (typeof value !== 'string' || !oneOf(options, value))) errors[key] = message;
  }
  if (values.country !== undefined && !/^[A-Z]{2}$/.test(values.country)) {
    errors.country = 'Country must be two upper-case letters.';
  }
  if (values.defaultCurrency !== undefined && !/^[A-Z]{3}$/.test(values.defaultCurrency)) {
    errors.defaultCurrency = 'Currency must be a 3-letter ISO code.';
  }
  if (values.language !== undefined && !/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/.test(values.language)) {
    errors.language = 'Language must be a tag such as en-IN.';
  }
  if (values.timezone !== undefined && !values.timezone.trim()) errors.timezone = 'Choose a timezone.';
  if (values.state !== undefined && values.state !== null && values.state.length > STATE_MAX_LENGTH) {
    errors.state = `State must be at most ${STATE_MAX_LENGTH} characters.`;
  }
  const precision = values.decimalPrecision;
  if (precision !== undefined && !(Number.isInteger(precision) && precision >= 0 && precision <= 4)) {
    errors.decimalPrecision = 'Decimal precision must be between 0 and 4.';
  }
  const month = values.financialYearStartMonth;
  if (month !== undefined && !(Number.isInteger(month) && month >= 1 && month <= 12)) {
    errors.financialYearStartMonth = 'Financial year start month must be between 1 and 12.';
  }
  const day = values.monthlyReportingStartDay;
  if (day !== undefined && !(Number.isInteger(day) && day >= REPORTING_DAY_MIN && day <= REPORTING_DAY_MAX)) {
    errors.monthlyReportingStartDay = `Reporting start day must be between ${REPORTING_DAY_MIN} and ${REPORTING_DAY_MAX}.`;
  }
  const landing = values.defaultLandingPage;
  if (landing !== undefined && !/^\/([A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*)?$/.test(landing)) {
    errors.defaultLandingPage = 'Landing page must be an in-app path starting with a single /.';
  }
  return errors;
}

/** Fields whose value differs from the saved preferences: the exact PATCH body. */
export function diffPreferences(saved: PreferencesDto, draft: PreferencesPatch): PreferencesPatch {
  const savedValues: Readonly<Record<string, unknown>> = { ...saved };
  const changed = Object.entries(draft).filter(([key, value]) => value !== undefined && value !== savedValues[key]);
  return Object.fromEntries(changed) as PreferencesPatch;
}
