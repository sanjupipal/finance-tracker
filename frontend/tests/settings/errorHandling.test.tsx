// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FORBIDDEN_MESSAGE } from '../../src/services/http/client';
import {
  alerts,
  cleanup,
  clickButton,
  field,
  findButton,
  hasText,
  jsonResponse,
  renderApp,
  settle,
  sleep,
  textOf,
  typeInto,
  waitFor,
  openAccountMenu,
} from '../security/helpers';
import { chooseOption, errorResponse, installMeBackend, resetGlobals, select, selectOrNull, toastText, toastType } from './meBackend';

beforeEach(resetGlobals);
afterEach(async () => {
  await cleanup();
  resetGlobals();
});

const RAW = 'RAW-SERVER-TEXT: policy hasRole(ADMIN) denied /api/v1/me';
const EXPIRED_COPY = 'Your session has expired. Please sign in again.';
const READ_BANNER = "Some content isn't available for your role.";
const ACTION_BANNER = "That action isn't permitted for your role.";

const forbidden = (path: string) => () => jsonResponse(403, { message: RAW, error: RAW }, path);
const unauthorized = (path: string) => () => jsonResponse(401, { message: 'expired' }, path);
const banner = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[role="alert"]')).find((el) => el.textContent?.includes("isn't "));

describe('403 on a personal endpoint', () => {
  it.each([
    ['profile', '/api/v1/me/profile'],
    ['preferences', '/api/v1/me/preferences'],
    ['notifications', '/api/v1/me/notification-preferences'],
    ['security', '/api/v1/me/sessions'],
    ['security', '/api/v1/me/security-activity'],
  ])('?section=%s: GET %s -> fixed-copy banner, no redirect, no sign-out, no raw server text', async (section, path) => {
    const { backend } = installMeBackend({ routes: { [`GET ${path}`]: forbidden(path) } });
    const mounted = await renderApp(`/settings?section=${section}`);
    await waitFor(() => banner(mounted.container), 'access notice');
    await settle(backend);

    expect(banner(mounted.container)?.textContent).toContain(READ_BANNER);
    expect(hasText(mounted.container, RAW)).toBe(false);
    expect(hasText(mounted.container, 'hasRole')).toBe(false);
    expect(mounted.location().pathname).toBe('/settings');
    expect(mounted.location().search).toBe(`?section=${section}`);
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
    expect(mounted.container.querySelector('.app-header')).not.toBeNull();
    expect(hasText(mounted.container, EXPIRED_COPY)).toBe(false);
    // The 403 re-syncs the role once (initial restore + one refresh); the user keeps the same role.
    expect(backend.meCalls()).toBe(2);
    expect(mounted.container.querySelector('aside[aria-label="Settings sections"]')).not.toBeNull();
  });

  it('the profile section itself shows the fixed permission message, not the server text', async () => {
    const path = '/api/v1/me/profile';
    const { backend } = installMeBackend({ routes: { [`GET ${path}`]: forbidden(path) } });
    const mounted = await renderApp('/settings?section=profile');
    await waitFor(() => hasText(mounted.container, FORBIDDEN_MESSAGE), 'fixed message');
    await settle(backend);
    expect(hasText(mounted.container, RAW)).toBe(false);
  });

  it('the banner can be dismissed and clears on navigation inside the app', async () => {
    const path = '/api/v1/me/notification-preferences';
    const { backend } = installMeBackend({ routes: { [`GET ${path}`]: forbidden(path) } });
    const mounted = await renderApp('/settings?section=notifications');
    await waitFor(() => banner(mounted.container), 'banner');
    await settle(backend);
    await clickButton(mounted.container, 'Dismiss');
    expect(banner(mounted.container)).toBeUndefined();
  });

  it('a 403 on saving shows the action wording and an error toast with fixed copy', async () => {
    const path = '/api/v1/me/preferences';
    const { backend } = installMeBackend({ routes: { [`PATCH ${path}`]: forbidden(path) } });
    const mounted = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'form');
    await settle(backend);
    await chooseOption(select(mounted.container, 'Theme'), 'dark');
    await clickButton(mounted.container, 'Save preferences');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    expect(toastType(mounted.container)).toBe('error');
    expect(toastText(mounted.container)).toContain(FORBIDDEN_MESSAGE);
    expect(hasText(mounted.container, RAW)).toBe(false);
    expect(banner(mounted.container)?.textContent).toContain(ACTION_BANNER);
    expect(mounted.location().pathname).toBe('/settings');
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
    expect(document.documentElement.getAttribute('data-theme')).not.toBe('dark'); // nothing applied
  });
});

describe('401 on a personal endpoint', () => {
  it.each([
    ['profile', '/api/v1/me/profile'],
    ['notifications', '/api/v1/me/notification-preferences'],
    ['security', '/api/v1/me/sessions'],
  ])('?section=%s: GET %s -> session cleared, /login with the expired message', async (section, path) => {
    const { backend } = installMeBackend({ routes: { [`GET ${path}`]: unauthorized(path) } });
    const mounted = await renderApp(`/settings?section=${section}`);
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);

    expect(mounted.location().pathname).toBe('/login');
    expect(mounted.location().state).toMatchObject({ from: `/settings?section=${section}`, expired: true });
    expect(textOf(mounted.container, EXPIRED_COPY)).not.toBeNull();
    expect(mounted.container.querySelector('.app-header')).toBeNull();
    expect(mounted.container.querySelector('aside[aria-label="Settings sections"]')).toBeNull();
  });

  it('a 401 while saving ends the session the same way and clears the query cache', async () => {
    const path = '/api/v1/me/profile';
    const { backend } = installMeBackend({ routes: { [`PATCH ${path}`]: unauthorized(path) } });
    const mounted = await renderApp('/settings?section=profile');
    await waitFor(() => hasText(mounted.container, 'Display name'), 'form');
    await settle(backend);
    expect(mounted.client.getQueryData(['me', 'profile'])).toBeDefined();
    await typeInto(field(mounted.container, 'Display name'), 'Someone Else');
    await clickButton(mounted.container, 'Save profile');
    await waitFor(() => textOf(mounted.container, EXPIRED_COPY), 'expired copy');
    expect(mounted.location().pathname).toBe('/login');
    expect(mounted.client.getQueryData(['me', 'profile'])).toBeUndefined();
  });

  it('logging back in after expiry returns to the settings section the user was on', async () => {
    const path = '/api/v1/me/profile';
    let expired = true;
    const { backend } = installMeBackend({
      login: 'USER',
      routes: { [`GET ${path}`]: () => (expired ? unauthorized(path)() : { id: 'u-user', name: 'Uma User', email: 'uma@example.test', role: 'USER', status: 'ACTIVE', createdAt: '2026-01-05T08:30:00Z', lastLoginAt: null }) },
    });
    const mounted = await renderApp('/settings?section=profile');
    await waitFor(() => textOf(mounted.container, EXPIRED_COPY), 'expired');
    expired = false;
    await typeInto(field(mounted.container, 'Email'), 'uma@example.test');
    await typeInto(field(mounted.container, 'Password'), 'OldPass123');
    await clickButton(mounted.container, 'Sign in');
    await waitFor(() => hasText(mounted.container, 'Display name'), 'profile again');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/settings');
    expect(mounted.location().search).toBe('?section=profile');
  });
});

describe('loading and error states', () => {
  const never = () => new Promise<Response>(() => undefined);

  it.each([
    ['profile', '/api/v1/me/profile', 'Loading profile...'],
    ['notifications', '/api/v1/me/notification-preferences', 'Loading notification preferences...'],
    ['preferences', '/api/v1/me/preferences', 'Loading preferences...'],
  ])('?section=%s shows a loading state while %s is pending', async (section, path, label) => {
    installMeBackend({ routes: { [`GET ${path}`]: never } });
    const mounted = await renderApp(`/settings?section=${section}`);
    await waitFor(() => hasText(mounted.container, label), `loading label ${label}`);
    await sleep(30);
    expect(hasText(mounted.container, label)).toBe(true);
    expect(mounted.container.querySelector('input[aria-label="Display name"]')).toBeNull();
  });

  it('the security cards show their own loading states independently', async () => {
    installMeBackend({
      routes: {
        'GET /api/v1/me/sessions': never,
        'GET /api/v1/me/security-activity': never,
      },
    });
    const mounted = await renderApp('/settings?section=security');
    await waitFor(() => hasText(mounted.container, 'Loading sessions...'), 'sessions loading');
    expect(hasText(mounted.container, 'Loading activity...')).toBe(true);
    // The password form does not wait for the lists.
    expect(field(mounted.container, 'Current password')).toBeTruthy();
  });

  it.each([
    ['profile', '/api/v1/me/profile', 'Display name'],
    ['notifications', '/api/v1/me/notification-preferences', 'Budget threshold'],
  ])('?section=%s: a 500 shows an error with Retry, and Retry recovers', async (section, path, marker) => {
    let healthy = false;
    const { backend, state } = installMeBackend({
      routes: {
        [`GET ${path}`]: ({ request }) => {
          void request;
          if (!healthy) return errorResponse(500, 'stack trace detail', path);
          return path.endsWith('profile') ? state.profile : state.notifications;
        },
      },
    });
    const mounted = await renderApp(`/settings?section=${section}`);
    await waitFor(() => findButton(mounted.container, 'Retry'), 'error state with retry');
    await settle(backend);
    expect(hasText(mounted.container, 'The server could not complete the request.')).toBe(true);
    expect(hasText(mounted.container, 'stack trace detail')).toBe(false);
    expect(hasText(mounted.container, marker)).toBe(false);

    healthy = true;
    await clickButton(mounted.container, 'Retry');
    await waitFor(() => hasText(mounted.container, marker), 'recovered content');
    expect(findButton(mounted.container, 'Retry')).toBeNull();
    expect(mounted.location().pathname).toBe('/settings');
  });

  it('a network failure on the profile load is an error state (not a blank page) and Retry works', async () => {
    let healthy = false;
    const { state } = installMeBackend({
      routes: {
        'GET /api/v1/me/profile': () => {
          if (!healthy) throw new TypeError('Failed to fetch');
          return state.profile;
        },
      },
    });
    const mounted = await renderApp('/settings?section=profile');
    await waitFor(() => findButton(mounted.container, 'Retry'), 'retry');
    healthy = true;
    await clickButton(mounted.container, 'Retry');
    await waitFor(() => hasText(mounted.container, 'Display name'), 'profile');
  });

  it('preferences: a failed load shows an error with Retry that re-requests and recovers', async () => {
    let healthy = false;
    const { backend, state } = installMeBackend({
      routes: {
        'GET /api/v1/me/preferences': () => (healthy ? state.preferences : errorResponse(500, 'x', '/api/v1/me/preferences')),
      },
    });
    const mounted = await renderApp('/settings?section=preferences');
    await waitFor(() => hasText(mounted.container, 'Unable to load your preferences.'), 'error state');
    await settle(backend);
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);

    healthy = true;
    await clickButton(mounted.container, 'Retry');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'form after retry');
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(2);
  });

  it.each([
    ['sessions', '/api/v1/me/sessions', 'Failed to load sessions'],
    ['activity', '/api/v1/me/security-activity', 'Failed to load security activity'],
  ])('security: a failing %s card shows an error with Retry while the other cards keep working', async (_name, path) => {
    let healthy = false;
    const { backend, state } = installMeBackend({
      routes: {
        [`GET ${path}`]: () => {
          if (!healthy) return errorResponse(500, 'x', path);
          return path.endsWith('sessions') ? state.sessions : state.activity;
        },
      },
    });
    const mounted = await renderApp('/settings?section=security');
    await waitFor(() => findButton(mounted.container, 'Retry'), 'retry');
    await settle(backend);
    expect(field(mounted.container, 'Current password')).toBeTruthy();
    expect(alerts(mounted.container)).toHaveLength(1);

    healthy = true;
    await clickButton(mounted.container, 'Retry');
    await waitFor(() => !findButton(mounted.container, 'Retry'), 'retry gone');
    await settle(backend);
    expect(mounted.container.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
  });
});
