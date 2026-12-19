// @vitest-environment jsdom
/**
 * ADMIN opening every administration section by URL. The heavy section bodies are replaced by
 * stubs that only record *which* section component mounted (and with which mode); routing,
 * authorization and the host's own requests stay real.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FORBIDDEN_TEXT, cleanup, hasText, renderApp, settle, waitFor } from '../security/helpers';
import { ADMIN_SECTION_KEYS, ADMIN_TITLES, activeSidebarEntry, clickSidebar, installMeBackend } from './meBackend';

vi.mock('../../src/features/settings/sections/HouseholdMembersSection', async () => {
  const { createElement } = await import('react');
  return { HouseholdMembersSection: () => createElement('div', { 'data-stub': 'household' }) };
});
vi.mock('../../src/features/settings/sections/AccountsCardsSection', async () => {
  const { createElement } = await import('react');
  return { AccountsCardsSection: () => createElement('div', { 'data-stub': 'accounts' }) };
});
vi.mock('../../src/features/settings/sections/MerchantRulesSection', async () => {
  const { createElement } = await import('react');
  return { MerchantRulesSection: () => createElement('div', { 'data-stub': 'rules' }) };
});
vi.mock('../../src/features/settings/sections/AutomationAndPlanningSection', async () => {
  const { createElement } = await import('react');
  return {
    AutomationAndPlanningSection: ({ mode }: { mode: string }) => createElement('div', { 'data-stub': mode }),
  };
});
vi.mock('../../src/features/settings/sections/IntegrationsAndSecuritySection', async () => {
  const { createElement } = await import('react');
  return {
    IntegrationsAndSecuritySection: ({ mode }: { mode: string }) => createElement('div', { 'data-stub': mode }),
  };
});
vi.mock('../../src/features/settings/sections/AiSection', async () => {
  const { createElement } = await import('react');
  return { AiSection: () => createElement('div', { 'data-stub': 'ai' }) };
});
vi.mock('../../src/features/settings/sections/BackupAndDiagnosticsSection', async () => {
  const { createElement } = await import('react');
  return {
    BackupAndDiagnosticsSection: ({ mode }: { mode: string }) => createElement('div', { 'data-stub': mode }),
  };
});

afterEach(cleanup);

const stubs = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-stub]')).map((el) => el.getAttribute('data-stub'));

describe('ADMIN opening administration sections by URL', () => {
  it.each(ADMIN_SECTION_KEYS.map((key, index) => [key, ADMIN_TITLES[index]] as const))(
    '?section=%s opens %s with exactly one matching admin component mounted',
    async (key, title) => {
      const { backend } = installMeBackend({ role: 'ADMIN' });
      const mounted = await renderApp(`/settings?section=${key}`);
      await waitFor(() => stubs(mounted.container).length > 0, `${key} admin component`);
      await settle(backend);

      expect(hasText(mounted.container, FORBIDDEN_TEXT)).toBe(false);
      expect(stubs(mounted.container)).toEqual([key]);
      expect(activeSidebarEntry(mounted.container)).toBe(title);
      expect(mounted.location().search).toBe(`?section=${key}`);
      // The admin host loads its reference data; none of it is a personal /me section request.
      expect(backend.find('/api/v1/settings/rules', 'GET')).toHaveLength(1);
      expect(backend.find(/\/api\/v1\/me\/(?!preferences$)/)).toEqual([]);
    },
  );

  it('ADMIN also opens every personal section and mounts no admin component there', async () => {
    for (const [key, marker] of [
      ['profile', 'Display name'],
      ['security', 'Change password'],
      ['preferences', 'Appearance and accessibility'],
      ['notifications', 'Financial alerts'],
    ] as const) {
      const { backend } = installMeBackend({ role: 'ADMIN' });
      const mounted = await renderApp(`/settings?section=${key}`);
      await waitFor(() => hasText(mounted.container, marker), `${key} content`);
      await settle(backend);
      expect(stubs(mounted.container)).toEqual([]);
      expect(hasText(mounted.container, FORBIDDEN_TEXT)).toBe(false);
      await cleanup();
    }
  });

  it('ADMIN switching from an admin section to a personal one unmounts the admin component', async () => {
    const { backend } = installMeBackend({ role: 'ADMIN' });
    const mounted = await renderApp('/settings?section=household');
    await waitFor(() => stubs(mounted.container).length > 0, 'household component');
    await settle(backend);

    await clickSidebar(mounted.container, 'Profile');
    await waitFor(() => hasText(mounted.container, 'Display name'), 'profile form');
    await settle(backend);
    expect(stubs(mounted.container)).toEqual([]);
    expect(mounted.location().search).toBe('?section=profile');
  });
});
