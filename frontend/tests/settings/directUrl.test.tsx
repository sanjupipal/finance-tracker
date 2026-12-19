// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { FORBIDDEN_TEXT, cleanup, hasText, renderApp, settle, textOf, waitFor } from '../security/helpers';
import { ADMIN_SECTION_KEYS, activeSidebarEntry, installMeBackend, sidebar } from './meBackend';

afterEach(cleanup);

const LANDING_HEADING = 'Your account identity. Only your display name can be changed here.';

/** Requests no USER may ever cause from the settings screens. */
const isSettingsAdminPath = (pathname: string) =>
  pathname.startsWith('/api/v1/settings-center') || pathname.startsWith('/api/v1/settings/');

describe('USER opening an administration section by URL', () => {
  it.each(ADMIN_SECTION_KEYS)('?section=%s renders Access denied in place with zero admin requests', async (key) => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp(`/settings?section=${key}`);
    await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), '403 page');
    await settle(backend);

    expect(textOf(mounted.container, FORBIDDEN_TEXT)).not.toBeNull();
    // In place: no redirect, no settings shell (so no admin component can be mounted under it).
    expect(mounted.location().pathname).toBe('/settings');
    expect(mounted.location().search).toBe(`?section=${key}`);
    expect(sidebar(mounted.container)).toBeNull();
    expect(mounted.container.querySelector('[role="group"][aria-label="Administration"]')).toBeNull();
    // The shell stays usable: the user is still signed in.
    expect(mounted.container.querySelector('.app-header')).not.toBeNull();

    expect(backend.adminOnly()).toEqual([]);
    expect(backend.requests.filter((r) => isSettingsAdminPath(r.pathname))).toEqual([]);
    expect(backend.find(/\/api\/v1\/me\/(?!preferences$)/)).toEqual([]); // personal sections did not mount either
  });

  it('a denied section does not mutate the URL into something else or leak admin copy', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings?section=backup');
    await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), '403 page');
    await settle(backend);
    expect(hasText(mounted.container, 'Backup & Data Management')).toBe(false);
    expect(hasText(mounted.container, 'Signed in as: Member')).toBe(true);
  });

  it('the legacy ?section=appearance link opens Preferences', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings?section=appearance');
    await waitFor(() => textOf(mounted.container, 'Appearance and accessibility'), 'preferences form');
    await settle(backend);
    expect(activeSidebarEntry(mounted.container)).toBe('Preferences');
    expect(hasText(mounted.container, FORBIDDEN_TEXT)).toBe(false);
    expect(backend.adminOnly()).toEqual([]);
  });

  it.each(['nonsense', 'overview', '', '__proto__', 'constructor', 'toString', 'HOUSEHOLD', 'household%20'])(
    'an unknown section (%j) falls back to Profile, never to an admin section',
    async (key) => {
      const { backend } = installMeBackend({ role: 'USER' });
      const mounted = await renderApp(`/settings?section=${key}`);
      await waitFor(() => textOf(mounted.container, LANDING_HEADING), 'profile');
      await settle(backend);
      expect(activeSidebarEntry(mounted.container)).toBe('Profile');
      expect(hasText(mounted.container, FORBIDDEN_TEXT)).toBe(false);
      expect(backend.adminOnly()).toEqual([]);
      expect(backend.requests.filter((r) => isSettingsAdminPath(r.pathname))).toEqual([]);
    },
  );

  it.each([
    ['profile', 'Display name'],
    ['security', 'Change password'],
    ['preferences', 'Appearance and accessibility'],
    ['notifications', 'Financial alerts'],
  ])('personal ?section=%s opens for a USER', async (key, marker) => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp(`/settings?section=${key}`);
    await waitFor(() => hasText(mounted.container, marker), `${key} content`);
    await settle(backend);
    expect(hasText(mounted.container, FORBIDDEN_TEXT)).toBe(false);
    expect(backend.adminOnly()).toEqual([]);
  });

  it('an administration section selected from the URL of an unauthenticated visitor goes to /login, not 403', async () => {
    const { backend } = installMeBackend({ me: null });
    const mounted = await renderApp('/settings?section=household');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/login');
    expect(backend.requests.filter((r) => r.pathname !== '/api/v1/auth/me')).toEqual([]);
  });
});
