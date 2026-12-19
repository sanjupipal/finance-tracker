// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getFormatPreferences } from '../../src/utils/format';
import {
  cleanup,
  clickButton,
  findButton,
  hasText,
  renderApp,
  settle,
  typeInto,
  waitFor,
} from '../security/helpers';
import {
  DEFAULT_PREFERENCES,
  checkbox,
  chooseOption,
  control,
  documentLook,
  errorResponse,
  installMeBackend,
  jsonBody,
  resetGlobals,
  select,
  selectOrNull,
  toastText,
  toastType,
  toggle,
} from './meBackend';

beforeEach(resetGlobals);
afterEach(async () => {
  await cleanup();
  resetGlobals();
});

async function openPreferences(role: 'USER' | 'ADMIN' = 'USER', preferences: Record<string, unknown> = {}) {
  const fake = installMeBackend({ role, state: { preferences: { ...DEFAULT_PREFERENCES, ...preferences } } });
  const mounted = await renderApp('/settings?section=preferences');
  await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'preferences form');
  await settle(fake.backend);
  return { ...fake, mounted };
}

describe('Preferences section', () => {
  it('loads from the single GET /me/preferences already made by the provider and fills the form', async () => {
    const { backend, mounted } = await openPreferences('USER', { theme: 'dark', defaultCurrency: 'EUR' });
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);
    expect(select(mounted.container, 'Theme').value).toBe('dark');
    expect(select(mounted.container, 'Default currency').value).toBe('EUR');
    expect(select(mounted.container, 'Date format').value).toBe('DD/MM/YYYY');
    expect(control(mounted.container, 'Reporting start day').value).toBe('1');
    expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(true);
    // Loading applied the stored look to the document without any save.
    expect(documentLook()['data-theme']).toBe('dark');
  });

  it('changing theme and currency sends a PATCH containing only those two fields', async () => {
    const { backend, state, mounted } = await openPreferences();
    await chooseOption(select(mounted.container, 'Theme'), 'dark');
    await chooseOption(select(mounted.container, 'Default currency'), 'USD');
    expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(false);
    await clickButton(mounted.container, 'Save preferences');
    await waitFor(() => toastText(mounted.container), 'success toast');
    await settle(backend);

    const patches = backend.find('/api/v1/me/preferences', 'PATCH');
    expect(patches).toHaveLength(1);
    expect(jsonBody(patches[0])).toEqual({ theme: 'dark', defaultCurrency: 'USD' });
    expect(state.preferences.theme).toBe('dark');
    expect(toastText(mounted.container)).toContain('Preferences saved and applied.');
    expect(toastType(mounted.container)).toBe('success');
    expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(true);
    expect(findButton(mounted.container, 'Cancel')).toBeNull();
  });

  it('applies the saved theme and formats to the document immediately, with no reload and no refetch', async () => {
    const { backend, mounted } = await openPreferences();
    expect(documentLook()['data-theme']).not.toBe('dark');
    expect(getFormatPreferences().currency).toBe('INR');

    await chooseOption(select(mounted.container, 'Theme'), 'dark');
    // Unsaved edits are a draft only: the document does not change until Save succeeds.
    expect(documentLook()['data-theme']).not.toBe('dark');

    await chooseOption(select(mounted.container, 'Layout density'), 'compact');
    await chooseOption(select(mounted.container, 'Default currency'), 'USD');
    await chooseOption(select(mounted.container, 'Currency display'), 'CODE');
    await chooseOption(select(mounted.container, 'Decimal precision'), '0');
    await toggle(checkbox(mounted.container, 'Reduced motion (disable transitions)'));
    await toggle(checkbox(mounted.container, 'High contrast borders & labels'));
    await clickButton(mounted.container, 'Save preferences');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    expect(documentLook()).toEqual({
      'data-theme': 'dark',
      'data-density': 'compact',
      'data-motion': 'reduced',
      'data-contrast': 'high',
    });
    expect(getFormatPreferences()).toMatchObject({ currency: 'USD', currencyDisplayStyle: 'CODE', decimalPrecision: 0 });
    // The live preview in the same form reflects the new format, and nothing was re-read.
    expect(hasText(mounted.container, 'Preview amount: USD 1,25,431')).toBe(true);
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);
    expect(backend.find('/api/v1/me/preferences', 'PATCH')).toHaveLength(1);
  });

  it('sends booleans and numbers with their JSON types, not as strings', async () => {
    const { backend, mounted } = await openPreferences();
    await chooseOption(select(mounted.container, 'FY start month'), '1');
    await chooseOption(select(mounted.container, 'Decimal precision'), '3');
    await toggle(checkbox(mounted.container, 'Use Indian number grouping (lakhs/crores, e.g. 1,25,000)'));
    await typeInto(control(mounted.container, 'Reporting start day'), '15');
    await clickButton(mounted.container, 'Save preferences');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);
    expect(jsonBody(backend.find('/api/v1/me/preferences', 'PATCH')[0])).toEqual({
      financialYearStartMonth: 1,
      decimalPrecision: 3,
      indianNumberGrouping: false,
      monthlyReportingStartDay: 15,
    });
  });

  it('never puts updatedAt, profile fields or unchanged values in the PATCH body', async () => {
    const { backend, mounted } = await openPreferences('USER', { updatedAt: '2026-12-01T00:00:00Z' });
    await chooseOption(select(mounted.container, 'Preferred chart style'), 'LINE');
    await clickButton(mounted.container, 'Save preferences');
    await settle(backend);
    const body = jsonBody(backend.find('/api/v1/me/preferences', 'PATCH')[0]) as Record<string, unknown>;
    expect(body).toEqual({ chartStyle: 'LINE' });
    for (const forbidden of ['updatedAt', 'id', 'email', 'role', 'name', 'userId']) expect(body).not.toHaveProperty(forbidden);
  });

  it('setting a field back to its saved value drops it from the diff (Save stays disabled)', async () => {
    const { backend, mounted } = await openPreferences();
    await chooseOption(select(mounted.container, 'Theme'), 'dark');
    expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(false);
    await chooseOption(select(mounted.container, 'Theme'), 'system');
    expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(true);
    expect(backend.find('/api/v1/me/preferences', 'PATCH')).toEqual([]);
  });

  it('Cancel discards the draft without any request or document change', async () => {
    const { backend, mounted } = await openPreferences();
    const before = documentLook();
    await chooseOption(select(mounted.container, 'Theme'), 'dark');
    await clickButton(mounted.container, 'Cancel');
    expect(select(mounted.container, 'Theme').value).toBe('system');
    expect(documentLook()).toEqual(before);
    await settle(backend);
    expect(backend.find('/api/v1/me/preferences', 'PATCH')).toEqual([]);
  });

  it('an out-of-range reporting day is flagged and blocks Save (never silently clamped)', async () => {
    const { backend, mounted } = await openPreferences();
    for (const value of ['0', '29', '']) {
      await typeInto(control(mounted.container, 'Reporting start day'), value);
      expect(hasText(mounted.container, 'Reporting start day must be between 1 and 28.')).toBe(true);
      expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(true);
    }
    await typeInto(control(mounted.container, 'Reporting start day'), '28');
    expect(hasText(mounted.container, 'Reporting start day must be between 1 and 28.')).toBe(false);
    expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(false);
    mounted.container.querySelector('form')?.requestSubmit();
    await settle(backend);
    expect(jsonBody(backend.find('/api/v1/me/preferences', 'PATCH')[0])).toEqual({ monthlyReportingStartDay: 28 });
  });

  it('a server 400 shows an error toast, keeps the draft and leaves the document untouched', async () => {
    const { backend, mounted } = await openPreferences();
    backend.setRoute('PATCH /api/v1/me/preferences', () =>
      errorResponse(400, 'timezone: must be a valid zone id', '/api/v1/me/preferences'),
    );
    const before = documentLook();
    await chooseOption(select(mounted.container, 'Theme'), 'dark');
    await clickButton(mounted.container, 'Save preferences');
    await waitFor(() => toastText(mounted.container), 'error toast');
    await settle(backend);
    expect(toastType(mounted.container)).toBe('error');
    expect(toastText(mounted.container)).toContain('timezone: must be a valid zone id');
    expect(select(mounted.container, 'Theme').value).toBe('dark');
    expect(documentLook()).toEqual(before);
    expect(findButton(mounted.container, 'Save preferences')?.disabled).toBe(false);
  });

  it('works the same for an ADMIN, against the same personal endpoint', async () => {
    const { backend, mounted } = await openPreferences('ADMIN');
    await chooseOption(select(mounted.container, 'Theme'), 'light');
    await clickButton(mounted.container, 'Save preferences');
    await settle(backend);
    expect(jsonBody(backend.find('/api/v1/me/preferences', 'PATCH')[0])).toEqual({ theme: 'light' });
    expect(backend.find(/settings-center\/user-preferences/)).toEqual([]);
  });
});

describe('Reset to defaults', () => {
  it('asks for confirmation first; Cancel sends nothing', async () => {
    const { backend, mounted } = await openPreferences('USER', { theme: 'dark' });
    await clickButton(mounted.container, 'Reset to defaults');
    const dialog = mounted.container.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Reset all preferences to defaults?');
    expect(dialog?.textContent).toContain('only affects your own account');
    expect(backend.find('/api/v1/me/preferences/reset')).toEqual([]);

    await clickButton(dialog as HTMLElement, 'Cancel');
    expect(mounted.container.querySelector('[role="dialog"]')).toBeNull();
    await settle(backend);
    expect(backend.find('/api/v1/me/preferences/reset')).toEqual([]);
    expect(select(mounted.container, 'Theme').value).toBe('dark');
  });

  it('Escape closes the confirmation without resetting', async () => {
    const { backend, mounted } = await openPreferences('USER', { theme: 'dark' });
    await clickButton(mounted.container, 'Reset to defaults');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(mounted.container.querySelector('[role="dialog"]')).toBeNull();
    await settle(backend);
    expect(backend.find('/api/v1/me/preferences/reset')).toEqual([]);
  });

  it('confirming POSTs /me/preferences/reset (no body) and applies the defaults immediately', async () => {
    const { backend, state, mounted } = await openPreferences('USER', { theme: 'dark', defaultCurrency: 'USD' });
    expect(documentLook()['data-theme']).toBe('dark');
    await clickButton(mounted.container, 'Reset to defaults');
    await clickButton(mounted.container.querySelector('[role="dialog"]') as HTMLElement, 'Reset preferences');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    const resets = backend.find('/api/v1/me/preferences/reset');
    expect(resets).toHaveLength(1);
    expect(resets[0].method).toBe('POST');
    expect(resets[0].body).toBeNull();
    expect(state.preferences.theme).toBe('system');
    expect(toastText(mounted.container)).toContain('Preferences reset to defaults.');
    expect(select(mounted.container, 'Theme').value).toBe('system');
    expect(select(mounted.container, 'Default currency').value).toBe('INR');
    expect(documentLook()['data-theme']).toBe('system');
    expect(getFormatPreferences().currency).toBe('INR');
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);
  });

  it('a failed reset shows an error toast and keeps the current preferences', async () => {
    const { backend, mounted } = await openPreferences('USER', { theme: 'dark' });
    backend.setRoute('POST /api/v1/me/preferences/reset', () =>
      errorResponse(500, 'internal detail that must not leak', '/api/v1/me/preferences/reset'),
    );
    await clickButton(mounted.container, 'Reset to defaults');
    await clickButton(mounted.container.querySelector('[role="dialog"]') as HTMLElement, 'Reset preferences');
    await waitFor(() => toastText(mounted.container), 'toast');
    expect(toastType(mounted.container)).toBe('error');
    expect(toastText(mounted.container)).not.toContain('internal detail');
    expect(select(mounted.container, 'Theme').value).toBe('dark');
    expect(documentLook()['data-theme']).toBe('dark');
  });
});
