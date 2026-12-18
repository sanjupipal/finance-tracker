// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  cleanup,
  field,
  hasText,
  installBackend,
  renderApp,
  settle,
  textOf,
  typeInto,
  utilityLabels,
  waitFor,
  waitForUtility,
} from '../security/helpers';
import {
  ADMIN_TITLES,
  PERSONAL_TITLES,
  activeSidebarEntry,
  installMeBackend,
  sidebar,
  sidebarEntries,
  sidebarGroupLabels,
} from './meBackend';

afterEach(cleanup);

const LANDING_HEADING = 'Your account identity. Only your display name can be changed here.';
const ADMIN_DESCRIPTION = 'Your account, plus household administration.';

describe('settings visibility by role', () => {
  it('USER sees only the Personal Settings group with the four personal sections', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => hasText(mounted.container, LANDING_HEADING), 'settings');
    await settle(backend);

    expect(sidebarGroupLabels(mounted.container)).toEqual(['Personal Settings']);
    expect(sidebarEntries(mounted.container, 'Personal Settings')).toEqual([...PERSONAL_TITLES]);
    expect(sidebarEntries(mounted.container, 'Administration')).toEqual([]);
  });

  it('USER sees no Administration heading, entry or admin copy anywhere on the page', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => hasText(mounted.container, LANDING_HEADING), 'settings');
    await settle(backend);

    expect(hasText(mounted.container, 'Administration')).toBe(false);
    for (const title of ADMIN_TITLES) expect(hasText(mounted.container, title)).toBe(false);
    for (const word of ['Household', 'Merchant', 'Diagnostics', 'Backup', 'Integrations']) {
      expect(hasText(mounted.container, word)).toBe(false);
    }
    // The section list offers exactly the four personal sections.
    const entries = Array.from(sidebar(mounted.container)?.querySelectorAll('button') ?? []).map(
      (el) => el.textContent?.trim(),
    );
    expect(entries).toEqual([...PERSONAL_TITLES]);
    // The heading copy does not advertise household administration.
    expect(textOf(mounted.container, 'Settings')).not.toBeNull();
    expect(hasText(mounted.container, ADMIN_DESCRIPTION)).toBe(false);
  });

  it('USER lands on their own profile without any admin request', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => hasText(mounted.container, LANDING_HEADING), 'profile');
    await settle(backend);

    expect(field(mounted.container, 'Email Address').value).toBe('uma@example.test');
    expect(backend.adminOnly()).toEqual([]);
    expect(backend.find(/settings-center/)).toEqual([]);
  });

  it('ADMIN sees both groups with every personal and administration section', async () => {
    const { backend } = installMeBackend({ role: 'ADMIN' });
    const mounted = await renderApp('/settings');
    await waitFor(() => hasText(mounted.container, LANDING_HEADING), 'settings');
    await settle(backend);

    expect(sidebarGroupLabels(mounted.container)).toEqual(['Personal Settings', 'Administration']);
    expect(sidebarEntries(mounted.container, 'Personal Settings')).toEqual([...PERSONAL_TITLES]);
    expect(sidebarEntries(mounted.container, 'Administration')).toEqual([...ADMIN_TITLES]);
    expect(hasText(mounted.container, ADMIN_DESCRIPTION)).toBe(true);
  });

  it('Profile is the open section by default for both roles', async () => {
    for (const role of ['USER', 'ADMIN'] as const) {
      const { backend } = installMeBackend({ role });
      const mounted = await renderApp('/settings');
      await waitFor(() => sidebar(mounted.container), `settings sidebar (${role})`);
      await settle(backend);
      expect(activeSidebarEntry(mounted.container)).toBe('Profile');
      await cleanup();
    }
  });

  it('the Settings links are in the account menu for USER and for ADMIN', async () => {
    for (const [role, expected] of [
      ['USER', ['Profile', 'Account settings']],
      ['ADMIN', ['Assistant', 'Profile', 'Account settings', 'Household settings']],
    ] as const) {
      const backend = installBackend({ me: role });
      const mounted = await renderApp('/');
      await waitForUtility(mounted.container, 'Account settings');
      await settle(backend);
      expect(await utilityLabels(mounted.container)).toEqual(expected);
      const link = Array.from(mounted.container.querySelectorAll<HTMLAnchorElement>('.profile-disclosure a')).find(
        (anchor) => anchor.textContent?.trim() === 'Account settings',
      );
      expect(link?.getAttribute('href')).toBe('/settings?section=preferences');
      await cleanup();
    }
  });

  it('USER can navigate from the shell link to /settings and lands on their preferences, not on a 403', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/');
    await waitForUtility(mounted.container, 'Account settings');
    const link = Array.from(mounted.container.querySelectorAll<HTMLAnchorElement>('.profile-disclosure a')).find(
      (anchor) => anchor.textContent?.trim() === 'Account settings',
    );
    await act(async () => {
      link?.click();
    });
    await waitFor(() => sidebar(mounted.container), 'settings page');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/settings');
    expect(mounted.location().search).toBe('?section=preferences');
    expect(hasText(mounted.container, 'Access denied (403)')).toBe(false);
  });

  it('the settings search never reveals administration entries to a USER', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => hasText(mounted.container, LANDING_HEADING), 'settings');
    await settle(backend);
    const search = mounted.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]');
    expect(search).not.toBeNull();
    // 'backup' and 'rule' are keywords of administration sections only.
    for (const query of ['backup', 'merchant', 'rag', 'diagnostics']) {
      if (search) await typeInto(search, query);
      expect(sidebarEntries(mounted.container, 'Administration')).toEqual([]);
      const entries = Array.from(sidebar(mounted.container)?.querySelectorAll('button') ?? []).map((el) => el.textContent);
      expect(entries).toEqual([]);
    }
    expect(backend.adminOnly()).toEqual([]);
  });
});
