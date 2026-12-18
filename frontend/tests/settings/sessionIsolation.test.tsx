// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFormatPreferences } from '../../src/utils/format';
import { FORBIDDEN_EVENT, UNAUTHORIZED_EVENT } from '../../src/services/http/client';
import {
  FORBIDDEN_TEXT,
  cleanup,
  clickButton,
  field,
  hasText,
  renderApp,
  settle,
  sleep,
  textOf,
  typeInto,
  waitFor,
  type Mounted,
  openAccountMenu,
} from '../security/helpers';
import {
  DEFAULT_PREFERENCES,
  chooseOption,
  clickSidebar,
  documentLook,
  installMeBackend,
  notificationsFor,
  profileFor,
  resetGlobals,
  select,
  selectOrNull,
  sidebarEntries,
  toastText,
} from './meBackend';

// Only the Household body is replaced (by a stub); everything around it is real.
vi.mock('../../src/features/settings/sections/HouseholdMembersSection', async () => {
  const { createElement } = await import('react');
  return { HouseholdMembersSection: () => createElement('div', { 'data-stub': 'household' }) };
});

beforeEach(resetGlobals);
afterEach(async () => {
  await cleanup();
  resetGlobals();
});

const BOB = { id: 'u-bob', name: 'Bob Other', email: 'bob@example.test', role: 'USER' };
type Who = 'A' | 'B';

const PREFS: Record<Who, typeof DEFAULT_PREFERENCES> = {
  A: {
    ...DEFAULT_PREFERENCES,
    theme: 'dark',
    layoutDensity: 'compact',
    reducedMotion: true,
    highContrast: true,
    defaultCurrency: 'USD',
    currencyDisplayStyle: 'CODE',
    decimalPrecision: 0,
    indianNumberGrouping: false,
    dateFormat: 'YYYY-MM-DD',
  },
  B: { ...DEFAULT_PREFERENCES, theme: 'light', defaultCurrency: 'EUR', dateFormat: 'MM/DD/YYYY' },
};

/** A fake backend where /me/** answers per signed-in user; POST /auth/login switches the user to Bob. */
function twoUserBackend() {
  let who: Who = 'A';
  const profiles = { A: profileFor('USER'), B: { ...profileFor('USER'), id: BOB.id, name: BOB.name, email: BOB.email } };
  const fake = installMeBackend({
    role: 'USER',
    routes: {
      'POST /api/v1/auth/login': () => {
        who = 'B';
        return BOB;
      },
      'GET /api/v1/me/profile': () => profiles[who],
      'GET /api/v1/me/preferences': () => PREFS[who],
      'GET /api/v1/me/notification-preferences': () =>
        notificationsFor('USER').map((n) => ({ ...n, label: `${who}:${n.label}` })),
    },
  });
  return { ...fake, who: () => who };
}

async function signInAsBob(mounted: Mounted) {
  await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
  await typeInto(field(mounted.container, 'Email'), BOB.email);
  await typeInto(field(mounted.container, 'Password'), 'BobPass123');
  await clickButton(mounted.container, 'Sign in');
}

/** Records every value `data-theme` takes, so a transient flash of another user's theme is caught. */
function watchTheme(): { seen: Array<string | null>; stop: () => void } {
  const seen: Array<string | null> = [];
  const observer = new MutationObserver(() => seen.push(document.documentElement.getAttribute('data-theme')));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return { seen, stop: () => observer.disconnect() };
}

describe('user A -> logout -> user B', () => {
  it("B sees B's data; A's document look, format settings and query cache are gone", async () => {
    const { backend } = twoUserBackend();
    const mounted = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'A preferences form');
    await settle(backend);
    expect(select(mounted.container, 'Theme').value).toBe('dark');
    expect(documentLook()).toEqual({
      'data-theme': 'dark',
      'data-density': 'compact',
      'data-motion': 'reduced',
      'data-contrast': 'high',
    });
    expect(getFormatPreferences()).toMatchObject({ currency: 'USD', decimalPrecision: 0, dateFormat: 'YYYY-MM-DD' });
    await clickSidebar(mounted.container, 'Profile');
    await waitFor(() => hasText(mounted.container, 'Display Name'), 'A profile');
    await settle(backend);
    expect(field(mounted.container, 'Display Name').value).toBe('Uma User');
    expect(mounted.client.getQueryData(['me', 'profile'])).toBeDefined();

    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    await clickButton(mounted.container, 'Sign out');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);

    // Nothing of A survives the sign-out.
    expect(documentLook()).toEqual({ 'data-theme': null, 'data-density': null, 'data-motion': null, 'data-contrast': null });
    expect(getFormatPreferences()).toMatchObject({ currency: 'INR', decimalPrecision: 2, dateFormat: 'DD/MM/YYYY', indianNumberGrouping: true });
    expect(mounted.client.getQueryCache().getAll()).toHaveLength(0);
    expect(hasText(mounted.container, 'Uma User')).toBe(false);

    const watch = watchTheme();
    const mark = backend.requests.length;
    await signInAsBob(mounted);
    // Sign-in returns to where A signed out (Profile): B's own profile, never A's.
    await waitFor(() => hasText(mounted.container, 'Display Name'), 'B profile');
    expect(field(mounted.container, 'Display Name').value).toBe('Bob Other');
    await clickSidebar(mounted.container, 'Preferences');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'B preferences form');
    await settle(backend);
    watch.stop();

    expect(select(mounted.container, 'Theme').value).toBe('light');
    expect(select(mounted.container, 'Default Currency').value).toBe('EUR');
    expect(select(mounted.container, 'Date Format').value).toBe('MM/DD/YYYY');
    expect(select(mounted.container, 'Layout Density').value).toBe('comfortable');
    expect(documentLook()).toEqual({
      'data-theme': 'light',
      'data-density': 'comfortable',
      'data-motion': 'normal',
      'data-contrast': 'normal',
    });
    expect(getFormatPreferences()).toMatchObject({ currency: 'EUR', dateFormat: 'MM/DD/YYYY' });
    // Never even flashed A's dark theme during B's sign-in.
    expect(watch.seen).not.toContain('dark');
    // A real request, not A's cached answer.
    expect(backend.since(mark).filter((r) => r.pathname === '/api/v1/me/preferences' && r.method === 'GET')).toHaveLength(1);
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(2);
    await openAccountMenu(mounted.container);
    expect(hasText(mounted.container, 'Uma User')).toBe(false);
    expect(hasText(mounted.container, 'Bob Other')).toBe(true); // shell shows the new identity
  });

  it('B opens Profile and Notifications and gets fresh requests with B data only', async () => {
    const { backend } = twoUserBackend();
    const mounted = await renderApp('/settings?section=profile');
    await waitFor(() => hasText(mounted.container, 'Display Name'), 'A profile');
    await clickSidebar(mounted.container, 'Notifications');
    await waitFor(() => hasText(mounted.container, 'A:Budget threshold'), 'A notifications');
    await settle(backend);
    expect(backend.find('/api/v1/me/profile', 'GET')).toHaveLength(1);
    expect(backend.find('/api/v1/me/notification-preferences', 'GET')).toHaveLength(1);

    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    await clickButton(mounted.container, 'Sign out');
    await signInAsBob(mounted);
    // Returns to /settings?section=notifications, the page A signed out from.
    await waitFor(() => hasText(mounted.container, 'B:Budget threshold'), 'B notifications');
    await settle(backend);
    expect(hasText(mounted.container, 'A:Budget threshold')).toBe(false);
    expect(backend.find('/api/v1/me/notification-preferences', 'GET')).toHaveLength(2);

    await clickSidebar(mounted.container, 'Profile');
    await waitFor(() => hasText(mounted.container, 'Display Name'), 'B profile');
    await settle(backend);
    expect(field(mounted.container, 'Display Name').value).toBe('Bob Other');
    expect(field(mounted.container, 'Email Address').value).toBe('bob@example.test');
    expect(backend.find('/api/v1/me/profile', 'GET')).toHaveLength(2);
    expect(hasText(mounted.container, 'uma@example.test')).toBe(false);
    expect(backend.adminOnly()).toEqual([]);
  });

  it("a save from A that finishes after sign-out is not applied to the document, nor to B", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { backend } = twoUserBackend();
    backend.setRoute('PATCH /api/v1/me/preferences', async () => {
      await gate;
      return { ...PREFS.A, theme: 'light', defaultCurrency: 'GBP' };
    });
    const mounted = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'A form');
    await settle(backend);
    await chooseOption(select(mounted.container, 'Default Currency'), 'GBP');
    await clickButton(mounted.container, 'Save Preferences'); // PATCH now hangs

    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    await clickButton(mounted.container, 'Sign out');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await sleep(30); // the PATCH is still in flight, so `settle` would wait for it
    expect(documentLook()['data-theme']).toBeNull();
    release?.();
    await sleep(50);

    expect(documentLook()['data-theme']).toBeNull();
    expect(getFormatPreferences().currency).toBe('INR');

    await signInAsBob(mounted);
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'B form');
    await settle(backend);
    expect(select(mounted.container, 'Default Currency').value).toBe('EUR');
    expect(getFormatPreferences().currency).toBe('EUR');
  });

  it('an expired session (401 event) also drops the previous look before the next user signs in', async () => {
    const { backend } = twoUserBackend();
    const mounted = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'A form');
    await settle(backend);
    expect(documentLook()['data-theme']).toBe('dark');

    await act(async () => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    await waitFor(() => textOf(mounted.container, 'Your session has expired. Please sign in again.'), 'expired copy');
    await settle(backend);
    expect(documentLook()['data-theme']).toBeNull();
    expect(getFormatPreferences().currency).toBe('INR');
    expect(mounted.client.getQueryCache().getAll()).toHaveLength(0);
  });
});

describe('role changes via session refresh', () => {
  it('ADMIN -> USER on an open admin section: Access denied in place, Administration gone, no more admin requests', async () => {
    const backend = installMeBackend({ me: ['ADMIN', 'USER'] }).backend;
    const mounted = await renderApp('/settings?section=household');
    await waitFor(() => mounted.container.querySelector('[data-stub="household"]'), 'admin section');
    await settle(backend);
    expect(sidebarEntries(mounted.container, 'Administration')).toContain('Household & Members');
    mounted.client.setQueryData(['settings-overview'], [{ key: 'household', status: 'READY' }]);

    const mark = backend.requests.length;
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent(FORBIDDEN_EVENT, { detail: { method: 'GET', path: '/api/v1/settings-center/members' } }),
      );
    });
    await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), 'access denied');
    await settle(backend);

    expect(mounted.container.querySelector('[data-stub="household"]')).toBeNull();
    expect(mounted.container.querySelector('aside[aria-label="Settings sections"]')).toBeNull();
    expect(hasText(mounted.container, 'Household')).toBe(false);
    expect(mounted.location().search).toBe('?section=household');
    expect(backend.since(mark).filter((r) => r.pathname.startsWith('/api/v1/settings') || r.pathname === '/assistant')).toEqual([]);
    // Role changed: everything cached under ADMIN was dropped.
    expect(mounted.client.getQueryData(['settings-overview'])).toBeUndefined();
  });

  it('ADMIN -> USER on the overview: the Administration group disappears and its status request is not repeated', async () => {
    const backend = installMeBackend({ me: ['ADMIN', 'USER'] }).backend;
    const mounted = await renderApp('/settings');
    await waitFor(() => sidebarEntries(mounted.container, 'Administration').length > 0, 'admin entries');
    await settle(backend);
    expect(backend.find('/api/v1/settings-center/overview')).toHaveLength(1);

    const mark = backend.requests.length;
    await act(async () => {
      window.dispatchEvent(new CustomEvent(FORBIDDEN_EVENT, { detail: { method: 'GET', path: '/api/v1/x' } }));
    });
    await waitFor(() => sidebarEntries(mounted.container, 'Administration').length === 0, 'admin entries gone');
    await settle(backend);

    expect(sidebarEntries(mounted.container, 'Personal Settings')).toEqual(['Profile', 'Security', 'Preferences', 'Notifications']);
    expect(hasText(mounted.container, 'Administration')).toBe(false);
    expect(hasText(mounted.container, 'Household')).toBe(false);
    expect(backend.since(mark).filter((r) => r.pathname.startsWith('/api/v1/settings-center'))).toEqual([]);
    expect(backend.adminOnly().length).toBe(1); // only the pre-demotion overview request
  });

  it('USER -> ADMIN: the Administration group appears after the re-sync', async () => {
    const backend = installMeBackend({ me: ['USER', 'ADMIN'] }).backend;
    const mounted = await renderApp('/settings');
    await waitFor(() => hasText(mounted.container, 'Display Name'), 'settings');
    await settle(backend);
    expect(sidebarEntries(mounted.container, 'Administration')).toEqual([]);

    await act(async () => {
      window.dispatchEvent(new CustomEvent(FORBIDDEN_EVENT, { detail: { method: 'GET', path: '/api/v1/x' } }));
    });
    await waitFor(() => sidebarEntries(mounted.container, 'Administration').length === 11, 'admin entries');
    await settle(backend);
    expect(backend.find('/api/v1/settings-center/overview')).toHaveLength(1);
  });
});

describe('refresh restores the same user', () => {
  it("a remount (page reload) reloads the user's saved preferences from the backend", async () => {
    const { backend, state } = installMeBackend({ role: 'USER' });
    const first = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(first.container, 'Theme'), 'form');
    await settle(backend);
    await chooseOption(select(first.container, 'Theme'), 'dark');
    await chooseOption(select(first.container, 'Default Currency'), 'USD');
    await clickButton(first.container, 'Save Preferences');
    await waitFor(() => toastText(first.container), 'saved');
    await settle(backend);
    expect(state.preferences.theme).toBe('dark');
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);

    // "Reload": new React tree, new query client, and the document starts clean.
    await first.unmount();
    resetGlobals();
    expect(documentLook()['data-theme']).toBeNull();

    const second = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(second.container, 'Theme'), 'form after reload');
    await settle(backend);

    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(2);
    expect(select(second.container, 'Theme').value).toBe('dark');
    expect(select(second.container, 'Default Currency').value).toBe('USD');
    expect(documentLook()['data-theme']).toBe('dark');
    expect(getFormatPreferences().currency).toBe('USD');
    expect(second.container.querySelector('.toast')).toBeNull();
  });

  it('reload restores profile edits and keeps the same identity in the shell', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const first = await renderApp('/settings?section=profile');
    await waitFor(() => hasText(first.container, 'Display Name'), 'form');
    await typeInto(field(first.container, 'Display Name'), 'Uma Renamed');
    await clickButton(first.container, 'Save Profile');
    await waitFor(() => toastText(first.container), 'saved');
    await settle(backend);
    await first.unmount();

    const second = await renderApp('/settings?section=profile');
    await waitFor(() => hasText(second.container, 'Display Name'), 'form after reload');
    await settle(backend);
    expect(field(second.container, 'Display Name').value).toBe('Uma Renamed');
  });
});
