import type { NotificationPreferenceDto, NotificationPreferencePatch } from '../../services/api/me';

/** Editable, string-typed form state for one alert; converted to a minimal PATCH body on save. */
export interface AlertDraft {
  enabled: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  frequency: string;
  threshold: string;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface AlertErrors {
  threshold?: string;
  quietHoursStart?: string;
  quietHoursEnd?: string;
}

export const FREQUENCY_OPTIONS = [
  { value: 'IMMEDIATE', label: 'Immediate' },
  { value: 'DAILY', label: 'Daily Digest' },
  { value: 'WEEKLY', label: 'Weekly Digest' },
] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const THRESHOLD_PATTERN = /^\d{1,13}(\.\d{1,2})?$/;

export function toAlertDraft(alert: NotificationPreferenceDto): AlertDraft {
  return {
    enabled: alert.enabled,
    inAppEnabled: alert.inAppEnabled,
    emailEnabled: alert.emailEnabled,
    frequency: alert.frequency,
    threshold: alert.thresholdValue === null ? '' : String(alert.thresholdValue),
    quietHoursStart: alert.quietHoursStart ?? '',
    quietHoursEnd: alert.quietHoursEnd ?? '',
  };
}

export function validateAlertDraft(alert: NotificationPreferenceDto, draft: AlertDraft): AlertErrors {
  const errors: AlertErrors = {};
  if (alert.thresholdValue !== null && !THRESHOLD_PATTERN.test(draft.threshold.trim())) {
    errors.threshold = 'Enter a number of 0 or more with at most 2 decimals.';
  }
  if (draft.quietHoursStart !== '' && !TIME_PATTERN.test(draft.quietHoursStart)) {
    errors.quietHoursStart = 'Use 24-hour HH:mm.';
  }
  if (draft.quietHoursEnd !== '' && !TIME_PATTERN.test(draft.quietHoursEnd)) {
    errors.quietHoursEnd = 'Use 24-hour HH:mm.';
  }
  return errors;
}

/** Only the fields that changed; an emptied quiet-hour box is sent as "" (the server clears it). */
export function diffAlert(alert: NotificationPreferenceDto, draft: AlertDraft): NotificationPreferencePatch {
  const patch: NotificationPreferencePatch = {};
  const saved = toAlertDraft(alert);
  if (draft.enabled !== saved.enabled) patch.enabled = draft.enabled;
  if (draft.inAppEnabled !== saved.inAppEnabled) patch.inAppEnabled = draft.inAppEnabled;
  if (draft.emailEnabled !== saved.emailEnabled) patch.emailEnabled = draft.emailEnabled;
  if (draft.frequency !== saved.frequency) patch.frequency = draft.frequency;
  if (alert.thresholdValue !== null && Number(draft.threshold) !== alert.thresholdValue) {
    patch.thresholdValue = Number(draft.threshold);
  }
  if (draft.quietHoursStart !== saved.quietHoursStart) patch.quietHoursStart = draft.quietHoursStart;
  if (draft.quietHoursEnd !== saved.quietHoursEnd) patch.quietHoursEnd = draft.quietHoursEnd;
  return patch;
}

const CATEGORY_TITLES: Readonly<Record<string, string>> = {
  FINANCIAL: 'Financial alerts',
  SYSTEM: 'System alerts',
};

export function categoryTitle(category: string): string {
  if (Object.hasOwn(CATEGORY_TITLES, category)) return CATEGORY_TITLES[category];
  const lower = category.toLowerCase().replace(/[_-]+/g, ' ');
  return `${lower.charAt(0).toUpperCase()}${lower.slice(1)} alerts`;
}

/** Groups alerts by category, keeping FINANCIAL first, then SYSTEM, then the rest alphabetically. */
export function groupByCategory(alerts: readonly NotificationPreferenceDto[]): Array<[string, NotificationPreferenceDto[]]> {
  const groups = new Map<string, NotificationPreferenceDto[]>();
  for (const alert of alerts) groups.set(alert.category, [...(groups.get(alert.category) ?? []), alert]);
  const rank = (category: string) => (category === 'FINANCIAL' ? 0 : category === 'SYSTEM' ? 1 : 2);
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}
