// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  FORBIDDEN_EVENT,
  FORBIDDEN_MESSAGE,
  UNAUTHORIZED_EVENT,
  getJson,
  postJson,
  type ForbiddenEventDetail,
} from '../../src/services/http/client';
import { isAdminOnly } from './backendAccess';
import {
  FORBIDDEN_TEXT,
  cleanup,
  clickButton,
  field,
  findButton,
  hasText,
  installBackend,
  alerts,
  jsonResponse,
  openAccountMenu,
  renderApp,
  settle,
  sleep,
  textOf,
  typeInto,
  utilityLabels,
  waitForUtility,
  USER_PREFERENCES,
  waitFor,
  type Mounted,
} from './helpers';

afterEach(cleanup);

const ASSISTANT_MARKER = 'Suggested Questions';
const OVERVIEW_MARKER = 'Safe to spend · next';
const EXPIRED_COPY = 'Your session has expired. Please sign in again.';

async function fireForbidden(method = 'GET', path = '/api/v1/x') {
  await act(async () => {
    window.dispatchEvent(new CustomEvent<ForbiddenEventDetail>(FORBIDDEN_EVENT, { detail: { method, path } }));
  });
}

function seedCache(mounted: Mounted) {
  mounted.client.setQueryData(['rbac-marker'], 'cached-under-previous-session');
}
const cacheSurvives = (mounted: Mounted) => mounted.client.getQueryData(['rbac-marker']) !== undefined;

describe('session restore', () => {
  it('a refresh restores a USER session with USER navigation', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);
    expect(await utilityLabels(mounted.container)).not.toContain('Assistant');
    await openAccountMenu(mounted.container);
    expect(textOf(mounted.container, 'Uma User')).not.toBeNull();
  });

  it('a refresh restores an ADMIN session with ADMIN navigation', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);
    expect(await utilityLabels(mounted.container)).toEqual(['Assistant', 'Profile', 'Account settings', 'Household settings']);
    await openAccountMenu(mounted.container);
    expect(textOf(mounted.container, 'Adam Admin')).not.toBeNull();
  });

  it('the role comes only from /me: a spoofed role in storage or the URL is ignored', async () => {
    window.localStorage.setItem('role', 'ADMIN');
    window.sessionStorage.setItem('role', 'ADMIN');
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/assistant?role=ADMIN');
    await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), '403 page');
    await settle(backend);
    expect(backend.adminOnly()).toEqual([]);
    window.localStorage.removeItem('role');
    window.sessionStorage.removeItem('role');
  });
});

describe('logout', () => {
  it('clears the session, permissions and query cache, and issues no further data requests', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const mounted = await renderApp('/assistant');
    await waitFor(() => hasText(mounted.container, ASSISTANT_MARKER), 'assistant page');
    await settle(backend);
    seedCache(mounted);
    expect(cacheSurvives(mounted)).toBe(true);

    const mark = backend.requests.length;
    await openAccountMenu(mounted.container);
    await clickButton(mounted.container, 'Sign out');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);

    expect(mounted.location().pathname).toBe('/login');
    expect(cacheSurvives(mounted)).toBe(false);
    expect(mounted.container.querySelector('.app-header')).toBeNull();
    expect(hasText(mounted.container, ASSISTANT_MARKER)).toBe(false);
    expect(backend.since(mark).map((r) => `${r.method} ${r.pathname}`)).toEqual(['POST /api/v1/auth/logout']);
  });

  it('is cleared locally even when the server call fails', async () => {
    const backend = installBackend({
      me: 'USER',
      routes: { 'POST /api/v1/auth/logout': () => jsonResponse(500, { message: 'boom' }, '/api/v1/auth/logout') },
    });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await openAccountMenu(mounted.container);
    await clickButton(mounted.container, 'Sign out');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);
  });

  it('does not leak the previous ADMIN permissions to the next user who signs in', async () => {
    // Each session has its own stored preferences: the ADMIN prefers dark, the USER light.
    let preferenceLoads = 0;
    const backend = installBackend({
      me: 'ADMIN',
      login: 'USER',
      routes: {
        'GET /api/v1/me/preferences': () => ({ ...USER_PREFERENCES, theme: preferenceLoads++ === 0 ? 'dark' : 'light' }),
      },
    });
    const mounted = await renderApp('/');
    await waitForUtility(mounted.container, 'Assistant');
    await settle(backend);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    seedCache(mounted);

    await openAccountMenu(mounted.container);
    await clickButton(mounted.container, 'Sign out');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await typeInto(field(mounted.container, 'Email'), 'uma@example.test');
    await typeInto(field(mounted.container, 'Password'), 'correct-horse');
    await clickButton(mounted.container, 'Sign in');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview as USER');
    await settle(backend);

    expect(await utilityLabels(mounted.container)).not.toContain('Assistant');
    expect(cacheSurvives(mounted)).toBe(false);
    // One load per session (ADMIN, then USER) from the personal endpoint, and the USER never
    // inherits the previous ADMIN's theme.
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(2);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(backend.find('/api/v1/settings-center/user-preferences')).toEqual([]);
  });
});

describe('role changes while the app is open', () => {
  it('USER promoted to ADMIN: a 403 re-sync reveals admin navigation and drops the cache', async () => {
    const backend = installBackend({ me: ['USER', 'ADMIN'] });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);
    expect(await utilityLabels(mounted.container)).not.toContain('Assistant');
    seedCache(mounted);

    await fireForbidden();
    await waitForUtility(mounted.container, 'Assistant');
    await settle(backend);

    expect(backend.meCalls()).toBe(2);
    expect(await utilityLabels(mounted.container)).toEqual(['Assistant', 'Profile', 'Account settings', 'Household settings']);
    expect(cacheSurvives(mounted)).toBe(false);
  });

  it('ADMIN demoted to USER on an admin-only page: the page switches to Access denied and stops requesting admin data', async () => {
    const backend = installBackend({ me: ['ADMIN', 'USER'] });
    const mounted = await renderApp('/assistant');
    await waitFor(() => hasText(mounted.container, ASSISTANT_MARKER), 'assistant page');
    await settle(backend);
    seedCache(mounted);

    const mark = backend.requests.length;
    await fireForbidden();
    await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), '403 page after demotion');
    await settle(backend);

    expect(hasText(mounted.container, ASSISTANT_MARKER)).toBe(false);
    expect(await utilityLabels(mounted.container)).not.toContain('Assistant');
    expect(cacheSurvives(mounted)).toBe(false);
    expect(backend.since(mark).filter((r) => isAdminOnly(r.method, r.pathname))).toEqual([]);
  });

  it('a re-sync that confirms the same role keeps the cache', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);
    seedCache(mounted);

    await fireForbidden();
    await waitFor(() => backend.meCalls() === 2, 'second /me');
    await settle(backend);
    expect(cacheSurvives(mounted)).toBe(true);
    await openAccountMenu(mounted.container);
    expect(textOf(mounted.container, 'Sign out')).not.toBeNull();
  });

  it('a re-sync whose /me fails ends the session with the expired message', async () => {
    const backend = installBackend({ me: ['USER', null] });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);

    await fireForbidden();
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    expect(textOf(mounted.container, EXPIRED_COPY)).not.toBeNull();
  });

  it('a re-sync that returns an unrecognised role locks the UI down', async () => {
    const backend = installBackend({ me: ['ADMIN', 'SUPERUSER'] });
    const mounted = await renderApp('/');
    await waitForUtility(mounted.container, 'Assistant');
    await settle(backend);

    await fireForbidden();
    await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), '403 page');
    await settle(backend);
    expect(await utilityLabels(mounted.container)).toEqual([]);
    expect(hasText(mounted.container, OVERVIEW_MARKER)).toBe(false);
  });
});

describe('401 handling', () => {
  it('a real 401 on a data request ends the session and explains why on /login', async () => {
    const backend = installBackend({
      me: 'USER',
      routes: { 'GET /api/v1/transactions': () => jsonResponse(401, { message: 'expired' }, '/api/v1/transactions') },
    });
    const mounted = await renderApp('/transactions');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);

    expect(mounted.location().pathname).toBe('/login');
    expect(mounted.location().state).toMatchObject({ from: '/transactions', expired: true });
    expect(textOf(mounted.container, EXPIRED_COPY)).not.toBeNull();
    expect(mounted.container.querySelector('.app-header')).toBeNull();
  });

  it('UNAUTHORIZED_EVENT clears cache and session', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);
    seedCache(mounted);

    await act(async () => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    await waitFor(() => textOf(mounted.container, EXPIRED_COPY), 'expired message');
    expect(mounted.location().pathname).toBe('/login');
    expect(cacheSurvives(mounted)).toBe(false);
  });

  it('a failed login does not show the expired message nor end any session', async () => {
    const backend = installBackend({ me: null, login: null });
    const mounted = await renderApp('/');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await typeInto(field(mounted.container, 'Email'), 'uma@example.test');
    await typeInto(field(mounted.container, 'Password'), 'wrong-pass');
    await clickButton(mounted.container, 'Sign in');
    await waitFor(() => textOf(mounted.container, 'Invalid email or password.'), 'login error');
    await settle(backend);
    expect(textOf(mounted.container, EXPIRED_COPY)).toBeNull();
  });
});

describe('403 handling', () => {
  const RAW = 'RAW-SERVER-TEXT: rule hasRole(ADMIN) denied for /api/v1/secret-thing';

  it('the HTTP client turns any 403 into a fixed-message ApiError and emits a path-only event', async () => {
    installBackend({
      routes: {
        'GET /api/v1/budgets': () => jsonResponse(403, { message: RAW, error: RAW }, '/api/v1/budgets'),
        'POST /api/v1/budgets': () => jsonResponse(403, RAW, '/api/v1/budgets'),
      },
    });
    const events: ForbiddenEventDetail[] = [];
    const listener = (event: Event) => events.push((event as CustomEvent<ForbiddenEventDetail>).detail);
    window.addEventListener(FORBIDDEN_EVENT, listener);
    try {
      const failure = await getJson('/api/v1/budgets?yearMonth=2026-12&personId=P01').catch((e: unknown) => e);
      expect(failure).toBeInstanceOf(ApiError);
      expect((failure as ApiError).status).toBe(403);
      expect((failure as ApiError).message).toBe(FORBIDDEN_MESSAGE);
      expect((failure as ApiError).details).toBeUndefined();
      expect(JSON.stringify(failure)).not.toContain('RAW-SERVER-TEXT');

      const postFailure = await postJson('/api/v1/budgets', { a: 1 }).catch((e: unknown) => e);
      expect((postFailure as ApiError).message).toBe(FORBIDDEN_MESSAGE);
      expect((postFailure as ApiError).details).toBeUndefined();
    } finally {
      window.removeEventListener(FORBIDDEN_EVENT, listener);
    }
    expect(events).toEqual([
      { method: 'GET', path: '/api/v1/budgets' }, // no query string: it can carry financial filters
      { method: 'POST', path: '/api/v1/budgets' },
    ]);
  });

  it('a 403 on a data GET shows a fixed banner, keeps the user signed in on the same page, and re-syncs /me', async () => {
    const backend = installBackend({
      me: 'USER',
      routes: { 'GET /api/v1/transactions': () => jsonResponse(403, { message: RAW }, '/api/v1/transactions') },
    });
    const mounted = await renderApp('/transactions');
    await waitFor(() => alerts(mounted.container).length > 0, 'access notice');
    await settle(backend);

    const notice = Array.from(mounted.container.querySelectorAll('[role="alert"]')).find((el) =>
      el.textContent?.includes("Some content isn't available for your role."),
    );
    expect(notice).toBeDefined();
    expect(hasText(mounted.container, RAW)).toBe(false);
    expect(hasText(mounted.container, 'secret-thing')).toBe(false);
    expect(mounted.location().pathname).toBe('/transactions');
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
    expect(mounted.container.querySelector('.app-header')).not.toBeNull();
    expect(backend.meCalls()).toBe(2); // initial restore + exactly one re-sync

    await clickButton(mounted.container, 'Dismiss');
    expect(hasText(mounted.container, "Some content isn't available for your role.")).toBe(false);
  });

  it('a 403 on a mutation shows the action wording', async () => {
    const backend = installBackend({
      me: 'USER',
      routes: { 'POST /api/v1/budgets': () => jsonResponse(403, { message: RAW }, '/api/v1/budgets') },
    });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);

    await act(async () => {
      await postJson('/api/v1/budgets', {}).catch(() => undefined);
    });
    await waitFor(() => hasText(mounted.container, "That action isn't permitted for your role."), 'action notice');
    expect(hasText(mounted.container, RAW)).toBe(false);
  });

  it('the banner clears when the user navigates to another page', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);
    await fireForbidden('GET', '/api/v1/x');
    await waitFor(() => hasText(mounted.container, "Some content isn't available for your role."), 'banner');

    const link = Array.from(mounted.container.querySelectorAll<HTMLAnchorElement>('.primary-nav a')).find(
      (a) => a.textContent?.trim() === 'Budget',
    );
    await act(async () => {
      link?.click();
    });
    await waitFor(() => mounted.location().pathname === '/planning', 'navigation');
    await settle(backend);
    expect(hasText(mounted.container, "Some content isn't available for your role.")).toBe(false);
  });

  it('two FORBIDDEN events inside 5s cause a single /me refresh; one after the window causes another', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/');
    await waitFor(() => hasText(mounted.container, OVERVIEW_MARKER), 'overview');
    await settle(backend);
    expect(backend.meCalls()).toBe(1);

    // Same tick: single-flight + throttle.
    await act(async () => {
      window.dispatchEvent(new CustomEvent(FORBIDDEN_EVENT, { detail: { method: 'GET', path: '/api/v1/a' } }));
      window.dispatchEvent(new CustomEvent(FORBIDDEN_EVENT, { detail: { method: 'GET', path: '/api/v1/b' } }));
    });
    await settle(backend);
    expect(backend.meCalls()).toBe(2);

    // After the first refresh has completed but still inside the 5s window: throttled.
    await fireForbidden('GET', '/api/v1/c');
    await sleep(50);
    await settle(backend);
    expect(backend.meCalls()).toBe(2);

    // Past the window: allowed again.
    const realNow = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 6_000);
    await fireForbidden('GET', '/api/v1/d');
    await settle(backend);
    expect(backend.meCalls()).toBe(3);
  });
});
