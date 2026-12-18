// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  clickButton,
  hasText,
  renderApp,
  settle,
  textOf,
  waitFor,
} from '../security/helpers';
import {
  chooseOption,
  clickSidebar,
  installMeBackend,
  resetGlobals,
  select,
  selectOrNull,
  toastText,
} from './meBackend';

// Only the Household body is replaced (by a stub); the host that wraps it stays real.
vi.mock('../../src/features/settings/sections/HouseholdMembersSection', async () => {
  const { createElement } = await import('react');
  return { HouseholdMembersSection: () => createElement('div', { 'data-stub': 'household' }) };
});

beforeEach(resetGlobals);
afterEach(async () => {
  await cleanup();
  resetGlobals();
});

const OVERVIEW = '/api/v1/settings-center/overview';
const isSettingsAdminPath = (pathname: string) =>
  pathname.startsWith('/api/v1/settings-center') || pathname.startsWith('/api/v1/settings/');

/** Which section's content is on screen (one marker per personal section). */
const MARKERS: Record<string, string> = {
  Profile: 'Display Name',
  Security: 'Change Password',
  Preferences: 'Appearance & Accessibility',
  Notifications: 'Financial alerts',
};

async function visit(mounted: Awaited<ReturnType<typeof renderApp>>, backend: Parameters<typeof settle>[0], title: string) {
  await clickSidebar(mounted.container, title);
  await waitFor(() => hasText(mounted.container, MARKERS[title]), `${title} content`);
  await settle(backend);
}

describe('request hygiene for a USER', () => {
  it('a full tour of every personal section makes no admin request and loads preferences once', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => textOf(mounted.container, 'Settings Overview'), 'overview');
    await settle(backend);

    for (const title of ['Profile', 'Security', 'Preferences', 'Notifications', 'Profile', 'Preferences', 'Security']) {
      await visit(mounted, backend, title);
    }
    await clickSidebar(mounted.container, 'Overview');
    await waitFor(() => textOf(mounted.container, 'Settings Overview'), 'overview again');
    await settle(backend);

    expect(backend.adminOnly()).toEqual([]);
    expect(backend.requests.filter((r) => isSettingsAdminPath(r.pathname))).toEqual([]);
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1); // provider only; the form reads its state
    expect(backend.find('/api/v1/me/preferences', 'PATCH')).toEqual([]);
    expect(backend.find('/api/v1/auth/me')).toHaveLength(1);
    // Every personal section did fetch its own data.
    for (const path of [
      '/api/v1/me/profile',
      '/api/v1/me/notification-preferences',
      '/api/v1/me/sessions',
      '/api/v1/me/security-activity',
    ]) {
      expect(backend.find(path, 'GET').length).toBeGreaterThan(0);
    }
    // No stray non-GET request during a read-only tour.
    expect(backend.requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it('every request of the tour goes through /api/v1 on the same origin with no query that carries personal data', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings?section=profile');
    await waitFor(() => hasText(mounted.container, 'Display Name'), 'profile');
    for (const title of ['Security', 'Preferences', 'Notifications']) await visit(mounted, backend, title);

    for (const request of backend.requests) expect(request.pathname.startsWith('/api/v1/')).toBe(true);
    const withQuery = backend.requests.filter((r) => r.search !== '');
    // The only query string is the capped activity list.
    expect(withQuery.map((r) => `${r.pathname}${r.search}`)).toEqual(['/api/v1/me/security-activity?limit=20']);
    expect(JSON.stringify(backend.requests)).not.toContain('uma@example.test');
  });

  it('saving preferences keeps hitting only /me/preferences and does not refetch or touch admin endpoints', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'form');
    await settle(backend);
    const mark = backend.requests.length;

    await chooseOption(select(mounted.container, 'Theme'), 'dark');
    await clickButton(mounted.container, 'Save Preferences');
    await waitFor(() => toastText(mounted.container), 'saved');
    await settle(backend);

    expect(backend.since(mark).map((r) => `${r.method} ${r.pathname}`)).toEqual(['PATCH /api/v1/me/preferences']);
    expect(backend.adminOnly()).toEqual([]);
  });

  it('an unknown or denied section does not request the administration overview', async () => {
    for (const section of ['nope', 'household']) {
      const { backend } = installMeBackend({ role: 'USER' });
      const mounted = await renderApp(`/settings?section=${section}`);
      await waitFor(() => hasText(mounted.container, section === 'nope' ? 'Settings Overview' : 'Access denied (403)'), 'page');
      await settle(backend);
      expect(backend.find(OVERVIEW)).toEqual([]);
      expect(backend.adminOnly()).toEqual([]);
      await cleanup();
    }
  });
});

describe('request hygiene for an ADMIN', () => {
  it('personal sections trigger no admin request; the overview request happens only when an admin area is on screen', async () => {
    const { backend } = installMeBackend({ role: 'ADMIN' });
    const mounted = await renderApp('/settings?section=profile');
    await waitFor(() => hasText(mounted.container, 'Display Name'), 'profile');
    await settle(backend);
    expect(backend.adminOnly()).toEqual([]);
    expect(backend.find(OVERVIEW)).toEqual([]);

    for (const title of ['Security', 'Preferences', 'Notifications', 'Profile']) {
      const mark = backend.requests.length;
      await visit(mounted, backend, title);
      expect(backend.since(mark).filter((r) => isSettingsAdminPath(r.pathname))).toEqual([]);
    }
    expect(backend.adminOnly()).toEqual([]);
    expect(backend.find(OVERVIEW)).toEqual([]);
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);

    // The overview is an administration area: the status badges are requested now, and only that.
    const mark = backend.requests.length;
    await clickSidebar(mounted.container, 'Overview');
    await waitFor(() => textOf(mounted.container, 'Settings Overview'), 'overview');
    await settle(backend);
    expect(backend.since(mark).filter((r) => isSettingsAdminPath(r.pathname)).map((r) => r.pathname)).toEqual([OVERVIEW]);
    expect(backend.adminOnly().map((r) => r.pathname)).toEqual([OVERVIEW]);

    // Back to a personal section: nothing administrative is requested again.
    const afterOverview = backend.requests.length;
    await visit(mounted, backend, 'Security');
    expect(backend.since(afterOverview).filter((r) => isSettingsAdminPath(r.pathname))).toEqual([]);
  });

  it('an admin section requests the administration data, and leaving it stops further admin traffic', async () => {
    const { backend } = installMeBackend({ role: 'ADMIN' });
    const mounted = await renderApp('/settings?section=preferences');
    await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'form');
    await settle(backend);
    expect(backend.find(OVERVIEW)).toEqual([]);

    await clickSidebar(mounted.container, 'Household & Members');
    await waitFor(() => mounted.container.querySelector('[data-stub="household"]'), 'household');
    await settle(backend);
    expect(backend.find(OVERVIEW)).toHaveLength(1);
    expect(backend.find('/api/v1/settings/rules', 'GET')).toHaveLength(1);

    const mark = backend.requests.length;
    await visit(mounted, backend, 'Notifications');
    expect(backend.since(mark).filter((r) => isSettingsAdminPath(r.pathname))).toEqual([]);
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);
  });

  it('ADMIN and USER read preferences from the same personal endpoint, never the removed settings-center one', async () => {
    for (const role of ['USER', 'ADMIN'] as const) {
      const { backend } = installMeBackend({ role });
      const mounted = await renderApp('/settings?section=preferences');
      await waitFor(() => selectOrNull(mounted.container, 'Theme'), 'form');
      await settle(backend);
      expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);
      expect(backend.find(/user-preferences|\/settings-center\/notifications/)).toEqual([]);
      await cleanup();
    }
  });
});
