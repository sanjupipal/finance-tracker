// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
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
import { PERSONAL_TITLES, control, installMeBackend, jsonBody, sidebar, sidebarEntries } from './meBackend';

const originalMatchMedia = window.matchMedia;

afterEach(async () => {
  await cleanup();
  window.matchMedia = originalMatchMedia;
});

/** Makes only the below-768px query match. */
function usePhoneViewport() {
  window.matchMedia = ((query: string) => ({
    matches: query === '(max-width: 767px)',
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

const dialog = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('[role="dialog"]')).at(-1) ?? null;

describe('settings section list on a phone', () => {
  it('is a sheet that holds only the permitted sections and closes after a choice', async () => {
    usePhoneViewport();
    const { backend } = installMeBackend({ role: 'USER' });
    const mounted = await renderApp('/settings');
    await waitFor(() => findButton(mounted.container, /^Section: Profile/), 'section button');
    await settle(backend);
    expect(sidebar(mounted.container)).toBeNull();
    expect(dialog(mounted.container)).toBeNull();

    await clickButton(mounted.container, /^Section: Profile/);
    const sheet = await waitFor(() => dialog(mounted.container), 'sheet');
    expect(Array.from(sheet.querySelectorAll('[role="group"] button')).map((b) => b.textContent)).toEqual([
      ...PERSONAL_TITLES,
    ]);

    await clickButton(sheet, 'Preferences');
    await waitFor(() => hasText(mounted.container, 'Appearance and accessibility'), 'preferences');
    expect(dialog(mounted.container)).toBeNull();
    expect(mounted.location().search).toBe('?section=preferences');
    expect(backend.adminOnly()).toEqual([]);
  });
});

describe('merchant rules', () => {
  const RULES = '/api/v1/settings-center/rules';

  it('lists rules first and creates one, after a test run, from a drawer with a priority', async () => {
    const { backend } = installMeBackend({
      role: 'ADMIN',
      fixtures: {
        '/api/v1/settings/categories': [{ id: 'C01', name: 'Food' }],
        [RULES]: [],
        [`${RULES}/audit`]: [],
      },
      routes: {
        [`POST ${RULES}/test`]: () => ({
          totalMatched: 2,
          wouldChangeCategory: 1,
          conflictingRulePatterns: [],
          sampleMatches: [],
          validPattern: true,
          validationMessage: '',
        }),
        [`POST ${RULES}`]: () => ({ id: 'R1' }),
      },
    });
    const mounted = await renderApp('/settings?section=rules');
    await waitFor(() => findButton(mounted.container, 'Add rule'), 'rules list');
    await settle(backend);
    expect(mounted.container.querySelector('input[aria-label="Rule pattern"]')).toBeNull();
    expect(sidebarEntries(mounted.container, 'Administration')).toContain('Transactions & Categorization');

    await clickButton(mounted.container, 'Add rule');
    const drawer = await waitFor(() => dialog(mounted.container), 'drawer');
    await typeInto(control(drawer, 'Rule pattern'), 'SWIGGY');
    await typeInto(control(drawer, 'Normalized merchant'), 'Swiggy');
    await typeInto(control(drawer, 'Rule priority'), '10');
    await clickButton(drawer, 'Test rule impact');
    await waitFor(() => hasText(drawer, '1 would change category'), 'test result');

    await clickButton(drawer, 'Save rule');
    await waitFor(() => !dialog(mounted.container), 'drawer closed');
    await settle(backend);
    const [created] = backend.requests.filter((r) => r.method === 'POST' && r.pathname === RULES);
    expect(jsonBody(created)).toMatchObject({ pattern: 'SWIGGY', merchantName: 'Swiggy', priority: 10 });
  });
});
