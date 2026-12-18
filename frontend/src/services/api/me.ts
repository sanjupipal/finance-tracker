import { deleteVoid, getJson, patchJson, postJsonVoid, postNoBodyJson } from '../http/client';

/**
 * The signed-in user's own settings ('/api/v1/me/**'). Identity comes from the session on the
 * server: no user id is ever sent or accepted from the client.
 */

export interface ProfileDto {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface PreferencesDto {
  language: string;
  country: string;
  state: string | null;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  firstDayOfWeek: string;
  defaultCurrency: string;
  currencyDisplayStyle: string;
  decimalPrecision: number;
  indianNumberGrouping: boolean;
  financialYearStartMonth: number;
  monthlyReportingStartDay: number;
  defaultTxDateRange: string;
  defaultDashboardPeriod: string;
  theme: string;
  layoutDensity: string;
  sidebarCollapsed: boolean;
  defaultLandingPage: string;
  chartStyle: string;
  tableDensity: string;
  reducedMotion: boolean;
  highContrast: boolean;
  updatedAt?: string;
}

/** Every field optional; the server leaves omitted fields unchanged. 'updatedAt' is server-owned. */
export type PreferencesPatch = Partial<Omit<PreferencesDto, 'updatedAt'>>;

export interface NotificationPreferenceDto {
  alertKey: string;
  category: string;
  label: string;
  description: string | null;
  enabled: boolean;
  thresholdValue: number | null;
  frequency: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  updatedAt?: string;
}

export type NotificationPreferencePatch = Partial<
  Pick<
    NotificationPreferenceDto,
    'enabled' | 'thresholdValue' | 'frequency' | 'inAppEnabled' | 'emailEnabled' | 'quietHoursStart' | 'quietHoursEnd'
  >
>;

export interface SecurityActivityDto {
  id: string;
  eventType: string;
  outcome: string;
  createdAt: string;
}

export interface SessionDto {
  /** Opaque handle, never the cookie value. */
  id: string;
  createdAt: string;
  lastAccessAt: string;
  expiresAt: string;
  current: boolean;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export const getProfile = () => getJson<ProfileDto>('/api/v1/me/profile');
export const updateProfile = (payload: { name: string }) => patchJson<ProfileDto>('/api/v1/me/profile', payload);

export const getPreferences = () => getJson<PreferencesDto>('/api/v1/me/preferences');
export const patchPreferences = (payload: PreferencesPatch) => patchJson<PreferencesDto>('/api/v1/me/preferences', payload);
export const resetPreferences = () => postNoBodyJson<PreferencesDto>('/api/v1/me/preferences/reset');

export const listNotificationPreferences = () =>
  getJson<NotificationPreferenceDto[]>('/api/v1/me/notification-preferences');
export const updateNotificationPreference = (alertKey: string, patch: NotificationPreferencePatch) =>
  patchJson<NotificationPreferenceDto>(`/api/v1/me/notification-preferences/${encodeURIComponent(alertKey)}`, patch);

export const changePassword = (payload: ChangePasswordPayload) => postJsonVoid('/api/v1/me/password/change', payload);

export const getSecurityActivity = (limit = 50) =>
  getJson<SecurityActivityDto[]>(`/api/v1/me/security-activity?limit=${encodeURIComponent(String(limit))}`);

export const listSessions = () => getJson<SessionDto[]>('/api/v1/me/sessions');
export const revokeSession = (id: string) => deleteVoid(`/api/v1/me/sessions/${encodeURIComponent(id)}`);
