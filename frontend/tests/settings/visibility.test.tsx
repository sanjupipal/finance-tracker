// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, hasText, installBackend, renderApp, settle, textOf, typeInto, waitFor } from '../security/helpers';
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

const OVERVIEW_HEADING = 'Settings Overview';

function utilityLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.nav-utilities a')).map((anchor) => anchor.textContent?.trim() ?? '');
}

describe('settings visibility by role', () => {
  it('USER sees only the Personal Settings group with the four personal sections', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => textOf(mounted.container, OVERVIEW_HEADING), 'settings overview');
    await settle(backend);

    expect(sidebarGroupLabels(mounted.container)).toEqual(['Personal Settings']);
    expect(sidebarEntries(mounted.container, 'Personal Settings')).toEqual([...PERSONAL_TITLES]);
    expect(sidebarEntries(mounted.container, 'Administration')).toEqual([]);
  });

  it('USER sees no Administration heading, entry, overview card or admin copy anywhere on the page', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => textOf(mounted.container, OVERVIEW_HEADING), 'settings overview');
    await settle(backend);

    expect(hasText(mounted.container, 'Administration')).toBe(false);
    for (const title of ADMIN_TITLES) expect(hasText(mounted.container, title)).toBe(false);
    for (const word of ['Household', 'Merchant', 'Diagnostics', 'Backup', 'Integrations']) {
      expect(hasText(mounted.container, word)).toBe(false);
    }
    // The overview grid offers exactly the four personal cards.
    const cards = Array.from(mounted.container.querySelectorAll('.settings-overview-card strong')).map(
      (el) => el.textContent?.trim(),
    );
    expect(cards).toEqual([...PERSONAL_TITLES]);
    // The heading copy does not advertise the household / system configuration centre.
    expect(textOf(mounted.container, 'Settings')).not.toBeNull();
    expect(hasText(mounted.container, 'Settings & Configuration Center')).toBe(false);
  });

  it('USER overview shows own profile and preference summaries without any admin request', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => hasText(mounted.container, 'INR · DD/MM/YYYY'), 'preferences summary');
    await settle(backend);

    expect(hasText(mounted.container, 'Uma User · uma@example.test')).toBe(true);
    expect(backend.adminOnly()).toEqual([]);
    expect(backend.find(/settings-center/)).toEqual([]);
  });

  it('ADMIN sees both groups with every personal and administration section', async () => {
    const { backend } = installMeBackend({ role: 'ADMIN' });
    const mounted = await renderApp('/settings');
    await waitFor(() => textOf(mounted.container, OVERVIEW_HEADING), 'settings overview');
    await settle(backend);

    expect(sidebarGroupLabels(mounted.container)).toEqual(['Personal Settings', 'Administration']);
    expect(sidebarEntries(mounted.container, 'Personal Settings')).toEqual([...PERSONAL_TITLES]);
    expect(sidebarEntries(mounted.container, 'Administration')).toEqual([...ADMIN_TITLES]);
    expect(hasText(mounted.container, 'Settings & Configuration Center')).toBe(true);
  });

  it('the Overview entry is active by default for both roles', async () => {
    for (const role of ['USER', 'ADMIN'] as const) {
      const { backend } = installMeBackend({ role });
      const mounted = await renderApp('/settings');
      await waitFor(() => sidebar(mounted.container), `settings sidebar (${role})`);
      await settle(backend);
      expect(activeSidebarEntry(mounted.container)).toBe('Overview');
      await cleanup();
    }
  });

  it('the Settings navigation item is present for USER and for ADMIN', async () => {
    for (const [role, expected] of [
      ['USER', ['Settings']],
      ['ADMIN', ['Ask AI', 'Settings']],
    ] as const) {
      const backend = installBackend({ me: role });
      const mounted = await renderApp('/');
      await waitFor(() => utilityLabels(mounted.container).includes('Settings'), `settings nav (${role})`);
      await settle(backend);
      expect(utilityLabels(mounted.container)).toEqual(expected);
      const link = Array.from(mounted.container.querySelectorAll<HTMLAnchorElement>('.nav-utilities a')).find(
        (anchor) => anchor.textContent?.trim() === 'Settings',
      );
      expect(link?.getAttribute('href')).toBe('/settings');
      await cleanup();
    }
  });

  it('USER can navigate from the shell link to /settings and lands on the overview, not on a 403', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/');
    await waitFor(() => utilityLabels(mounted.container).includes('Settings'), 'settings nav');
    const link = Array.from(mounted.container.querySelectorAll<HTMLAnchorElement>('.nav-utilities a')).find(
      (anchor) => anchor.textContent?.trim() === 'Settings',
    );
    link?.click();
    await waitFor(() => textOf(mounted.container, OVERVIEW_HEADING), 'settings overview');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/settings');
    expect(hasText(mounted.container, 'Access denied (403)')).toBe(false);
  });

  it('the settings search never reveals administration entries to a USER', async () => {
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => textOf(mounted.container, OVERVIEW_HEADING), 'settings overview');
    await settle(backend);
    const search = mounted.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]');
    expect(search).not.toBeNull();
    // 'backup' and 'rule' are keywords of administration sections only.
    for (const query of ['backup', 'merchant', 'rag', 'diagnostics']) {
      if (search) await typeInto(search, query);
      expect(sidebarEntries(mounted.container, 'Administration')).toEqual([]);
      const cards = Array.from(mounted.container.querySelectorAll('.settings-overview-card')).map((el) => el.textContent);
      expect(cards).toEqual([]);
    }
    expect(backend.adminOnly()).toEqual([]);
  });
});
