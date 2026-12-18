// @vitest-environment jsdom
/**
 * Stateful fake of the personal-settings backend (`/api/v1/me/**`) layered on the shared
 * `installBackend` harness, plus small DOM helpers for the settings screens. Test-only.
 */
import { act } from 'react';
import { applyFormatPreferences } from '../../src/utils/format';
import type {
  NotificationPreferenceDto,
  PreferencesDto,
  ProfileDto,
  SecurityActivityDto,
  SessionDto,
} from '../../src/services/api/me';
import {
  ADMIN_ME,
  USER_ME,
  USER_PREFERENCES,
  installBackend,
  jsonResponse,
  type Backend,
  type BackendOptions,
  type RouteHandler,
} from '../security/helpers';

export interface MeState {
  profile: ProfileDto;
  preferences: PreferencesDto;
  notifications: NotificationPreferenceDto[];
  activity: SecurityActivityDto[];
  sessions: SessionDto[];
  /** The "stored" password the fake compares `currentPassword` with. */
  password: string;
}

export type FakeRole = 'USER' | 'ADMIN';

export const CURRENT_PASSWORD = 'OldPass123';
export const NEW_PASSWORD = 'NewPass456';
export const DEFAULT_PREFERENCES: PreferencesDto = { ...USER_PREFERENCES };

export function profileFor(role: FakeRole): ProfileDto {
  const me = role === 'ADMIN' ? ADMIN_ME : USER_ME;
  return {
    id: me.id,
    name: me.name,
    email: me.email,
    role,
    status: 'ACTIVE',
    createdAt: '2026-01-05T08:30:00Z',
    lastLoginAt: '2026-12-17T09:15:00Z',
  };
}

function alert(
  alertKey: string,
  category: string,
  label: string,
  overrides: Partial<NotificationPreferenceDto> = {},
): NotificationPreferenceDto {
  return {
    alertKey,
    category,
    label,
    description: `${label} description`,
    enabled: true,
    thresholdValue: null,
    frequency: 'IMMEDIATE',
    inAppEnabled: true,
    emailEnabled: false,
    quietHoursStart: null,
    quietHoursEnd: null,
    ...overrides,
  };
}

export function notificationsFor(role: FakeRole): NotificationPreferenceDto[] {
  const financial = [
    alert('budget_threshold', 'FINANCIAL', 'Budget threshold', { thresholdValue: 80 }),
    alert('bill_due', 'FINANCIAL', 'Bill due reminder', { thresholdValue: 3, frequency: 'DAILY' }),
    alert('large_transaction', 'FINANCIAL', 'Large transaction'),
  ];
  // SYSTEM alerts describe admin-only features: the real server returns them to ADMIN only.
  return role === 'ADMIN' ? [...financial, alert('backup_failed', 'SYSTEM', 'Backup failed')] : financial;
}

export function sessionsFor(): SessionDto[] {
  return [
    {
      id: 'aaaa1111aaaa1111',
      createdAt: '2026-12-17T09:15:00Z',
      lastAccessAt: '2026-12-18T07:00:00Z',
      expiresAt: '2026-12-25T09:15:00Z',
      current: true,
    },
    {
      id: 'bbbb2222bbbb2222',
      createdAt: '2026-12-10T10:00:00Z',
      lastAccessAt: '2026-12-16T18:30:00Z',
      expiresAt: '2026-12-24T10:00:00Z',
      current: false,
    },
  ];
}

export function activityFor(): SecurityActivityDto[] {
  return [
    { id: 'e3', eventType: 'PASSWORD_CHANGED', outcome: 'SUCCESS', createdAt: '2026-12-16T12:00:00Z' },
    { id: 'e2', eventType: 'LOGIN_FAILED', outcome: 'FAILURE', createdAt: '2026-12-15T12:00:00Z' },
    { id: 'e1', eventType: 'LOGIN_SUCCESS', outcome: 'SUCCESS', createdAt: '2026-12-14T12:00:00Z' },
  ];
}

export function initialState(role: FakeRole, overrides: Partial<MeState> = {}): MeState {
  return {
    profile: profileFor(role),
    preferences: { ...DEFAULT_PREFERENCES },
    notifications: notificationsFor(role),
    activity: activityFor(),
    sessions: sessionsFor(),
    password: CURRENT_PASSWORD,
    ...overrides,
  };
}

export interface MeBackendOptions extends Omit<BackendOptions, 'fixtures'> {
  /** Which role the fake server answers `/auth/me` with (default USER). Ignored when `me` is given. */
  role?: FakeRole;
  state?: Partial<MeState>;
  fixtures?: Record<string, unknown>;
}

export interface MeBackend {
  readonly backend: Backend;
  readonly state: MeState;
}

function bodyOf(request: { body: string | null }): Record<string, unknown> {
  return request.body ? (JSON.parse(request.body) as Record<string, unknown>) : {};
}

const ME = '/api/v1/me';

/** `Response` for an error answer: `{ message }` body, like the backend's error envelope. */
export function errorResponse(status: number, message: string, path: string): Response {
  return jsonResponse(status, { message }, path);
}

export function installMeBackend(options: MeBackendOptions = {}): MeBackend {
  const role: FakeRole = options.role ?? 'USER';
  const state = initialState(role, options.state);

  const routes: Record<string, RouteHandler> = {
    [`GET ${ME}/profile`]: () => state.profile,
    [`PATCH ${ME}/profile`]: ({ request }) => {
      state.profile = { ...state.profile, name: String(bodyOf(request).name ?? state.profile.name) };
      return state.profile;
    },
    [`GET ${ME}/preferences`]: () => state.preferences,
    [`PATCH ${ME}/preferences`]: ({ request }) => {
      state.preferences = { ...state.preferences, ...bodyOf(request) } as PreferencesDto;
      return state.preferences;
    },
    [`POST ${ME}/preferences/reset`]: () => {
      state.preferences = { ...DEFAULT_PREFERENCES };
      return state.preferences;
    },
    [`GET ${ME}/notification-preferences`]: () => state.notifications,
    [`POST ${ME}/password/change`]: ({ request }) => {
      const body = bodyOf(request);
      if (body.currentPassword !== state.password) {
        return errorResponse(400, 'Current password is incorrect.', `${ME}/password/change`);
      }
      state.password = String(body.newPassword);
      return jsonResponse(204, undefined, `${ME}/password/change`);
    },
    [`GET ${ME}/security-activity`]: () => state.activity,
    [`GET ${ME}/sessions`]: () => state.sessions,
  };

  for (const item of state.notifications) {
    const path = `${ME}/notification-preferences/${encodeURIComponent(item.alertKey)}`;
    routes[`PATCH ${path}`] = ({ request }) => {
      const index = state.notifications.findIndex((candidate) => candidate.alertKey === item.alertKey);
      state.notifications[index] = { ...state.notifications[index], ...bodyOf(request) } as NotificationPreferenceDto;
      return state.notifications[index];
    };
  }
  for (const session of state.sessions) {
    const path = `${ME}/sessions/${session.id}`;
    routes[`DELETE ${path}`] = () => {
      const target = state.sessions.find((candidate) => candidate.id === session.id);
      if (!target) return errorResponse(404, 'Session not found.', path);
      if (target.current) return errorResponse(400, 'Use sign out for the current session.', path);
      state.sessions = state.sessions.filter((candidate) => candidate.id !== session.id);
      return jsonResponse(204, undefined, path);
    };
  }

  const backend = installBackend({
    me: options.me === undefined ? role : options.me,
    login: options.login,
    fixtures: options.fixtures,
    routes: { ...routes, ...(options.routes ?? {}) },
  });
  return { backend, state };
}

// ── DOM helpers for the settings screens ─────────────────────────────────────

export function sidebar(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('aside[aria-label="Settings sections"]');
}

export function sidebarGroupLabels(container: HTMLElement): string[] {
  return Array.from(sidebar(container)?.querySelectorAll('[role="group"]') ?? []).map(
    (group) => group.getAttribute('aria-label') ?? '',
  );
}

/** Section buttons inside one sidebar group (the "Overview" button is not in any group). */
export function sidebarEntries(container: HTMLElement, group: string): string[] {
  const element = Array.from(sidebar(container)?.querySelectorAll('[role="group"]') ?? []).find(
    (candidate) => candidate.getAttribute('aria-label') === group,
  );
  return Array.from(element?.querySelectorAll('button') ?? []).map((button) => button.textContent?.trim() ?? '');
}

export function activeSidebarEntry(container: HTMLElement): string | null {
  const active = sidebar(container)?.querySelector('button.active');
  return active?.textContent?.trim() ?? null;
}

export async function clickSidebar(container: HTMLElement, title: string): Promise<void> {
  const button = Array.from(sidebar(container)?.querySelectorAll('button') ?? []).find(
    (candidate) => candidate.textContent?.trim() === title,
  );
  if (!button) throw new Error(`no sidebar entry ${title}`);
  await act(async () => {
    button.click();
  });
}

export function select(container: HTMLElement, label: string): HTMLSelectElement {
  const element = container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
  if (!element) throw new Error(`no select ${label}`);
  return element;
}

export function selectOrNull(container: HTMLElement, label: string): HTMLSelectElement | null {
  return container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
}

export function control(container: HTMLElement, label: string): HTMLInputElement {
  const element = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (!element) throw new Error(`no input ${label}`);
  return element;
}

/** A checkbox wrapped by `<label class="chip-check"><input/><span>text</span></label>`. */
export function checkbox(container: HTMLElement, text: string): HTMLInputElement {
  const label = Array.from(container.querySelectorAll('label.chip-check')).find(
    (candidate) => candidate.textContent?.trim() === text,
  );
  const input = label?.querySelector('input');
  if (!input) throw new Error(`no checkbox ${text}`);
  return input;
}

/** A checkbox addressed by its aria-label, searched inside `scope`. */
export function checkboxByAria(scope: HTMLElement, label: string): HTMLInputElement {
  const element = scope.querySelector<HTMLInputElement>(`input[type="checkbox"][aria-label="${label}"]`);
  if (!element) throw new Error(`no checkbox ${label}`);
  return element;
}

export async function chooseOption(element: HTMLSelectElement, value: string): Promise<void> {
  await act(async () => {
    element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

export async function toggle(element: HTMLInputElement): Promise<void> {
  await act(async () => {
    element.click();
  });
}

export function toastText(container: HTMLElement): string | null {
  return container.querySelector('.toast')?.textContent ?? null;
}

export function toastType(container: HTMLElement): 'success' | 'error' | null {
  const toast = container.querySelector('.toast');
  if (!toast) return null;
  return toast.classList.contains('toast-error') ? 'error' : 'success';
}

export function alertTexts(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('[role="alert"]')).map((el) => el.textContent ?? '');
}

/** Parsed JSON body of a recorded request. */
export function jsonBody(request: { body: string | null }): unknown {
  return request.body === null ? null : (JSON.parse(request.body) as unknown);
}

export const ADMIN_TITLES = [
  'Household & Members',
  'Accounts & Cards',
  'Transactions & Categorization',
  'Transaction Automation',
  'Budget & Financial Planning',
  'Statement Import Preferences',
  'Bank & Email Integrations',
  'AI & Automation',
  'System Security & Privacy',
  'Backup & Data Management',
  'Advanced & Diagnostics',
] as const;

export const PERSONAL_TITLES = ['Profile', 'Security', 'Preferences', 'Notifications'] as const;

export const ADMIN_SECTION_KEYS = [
  'household',
  'accounts',
  'rules',
  'automation',
  'budgets',
  'statement',
  'integrations',
  'ai',
  'security-events',
  'backup',
  'diagnostics',
] as const;

// ── Process-wide state the app writes outside React ──────────────────────────

const DOCUMENT_ATTRIBUTES = ['data-theme', 'data-density', 'data-motion', 'data-contrast'] as const;

/** Clears the document attributes and the format singleton so one test never inherits another's look. */
export function resetGlobals(): void {
  for (const attribute of DOCUMENT_ATTRIBUTES) document.documentElement.removeAttribute(attribute);
  applyFormatPreferences({
    currency: 'INR',
    currencyDisplayStyle: 'SYMBOL',
    decimalPrecision: 2,
    indianNumberGrouping: true,
    dateFormat: 'DD/MM/YYYY',
  });
}

export function documentLook(): Record<(typeof DOCUMENT_ATTRIBUTES)[number], string | null> {
  const root = document.documentElement;
  return {
    'data-theme': root.getAttribute('data-theme'),
    'data-density': root.getAttribute('data-density'),
    'data-motion': root.getAttribute('data-motion'),
    'data-contrast': root.getAttribute('data-contrast'),
  };
}
