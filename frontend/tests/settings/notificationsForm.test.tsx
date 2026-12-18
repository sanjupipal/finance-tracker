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
import {
  checkboxByAria,
  chooseOption,
  control,
  errorResponse,
  installMeBackend,
  jsonBody,
  notificationsFor,
  select,
  toastText,
  toastType,
  toggle,
  type FakeRole,
  type MeState,
} from './meBackend';

afterEach(cleanup);

const PATH = '/api/v1/me/notification-preferences';
const SAVE = 'Save notifications';
const saveButton = (container: HTMLElement) => findButton(container, SAVE);
const saveButtons = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('button')).filter((button) => /^Save/.test(button.textContent ?? ''));
const row = (container: HTMLElement, key: string) =>
  container.querySelector<HTMLElement>(`[data-alert-key="${key}"]`) as HTMLElement;
const cardTitles = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.card-title, h2, h3')).map((el) => el.textContent?.trim() ?? '');
const keysIn = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-alert-key]')).map((el) => el.getAttribute('data-alert-key'));

async function openNotifications(role: FakeRole = 'USER', state: Partial<MeState> = {}) {
  const fake = installMeBackend({ role, state });
  const mounted = await renderApp('/settings?section=notifications');
  await waitFor(() => mounted.container.querySelector('[data-alert-key]') || hasText(mounted.container, 'No notification'), 'alerts');
  await settle(fake.backend);
  return { ...fake, mounted };
}

describe('Notifications section: rendering', () => {
  it('groups alerts by category and shows a USER exactly what the server returned', async () => {
    const { backend, mounted } = await openNotifications('USER');
    expect(backend.find(PATH, 'GET')).toHaveLength(1);
    expect(keysIn(mounted.container)).toEqual(['budget_threshold', 'bill_due', 'large_transaction']);
    const titles = cardTitles(mounted.container);
    expect(titles).toContain('Financial alerts');
    expect(titles).not.toContain('System alerts');
    expect(hasText(mounted.container, 'Backup failed')).toBe(false);
  });

  it('shows an ADMIN the FINANCIAL group first, then SYSTEM, from the same endpoint', async () => {
    const { backend, mounted } = await openNotifications('ADMIN');
    const titles = cardTitles(mounted.container);
    expect(titles.indexOf('Financial alerts')).toBeGreaterThanOrEqual(0);
    expect(titles.indexOf('System alerts')).toBeGreaterThan(titles.indexOf('Financial alerts'));
    expect(keysIn(mounted.container)).toEqual(['budget_threshold', 'bill_due', 'large_transaction', 'backup_failed']);
    expect(backend.adminOnly()).toEqual([]);
  });

  it('does not invent alerts: a USER whose server list has no SYSTEM group never sees one, whatever the role label', async () => {
    const { mounted } = await openNotifications('USER', { notifications: notificationsFor('USER').slice(0, 1) });
    expect(keysIn(mounted.container)).toEqual(['budget_threshold']);
    expect(cardTitles(mounted.container)).not.toContain('System alerts');
  });

  it('titles an unknown category gracefully and sorts it after FINANCIAL and SYSTEM', async () => {
    const base = notificationsFor('ADMIN');
    const odd = { ...base[0], alertKey: 'odd_one', label: 'Odd one', category: 'GOAL_TRACKING' };
    const { mounted } = await openNotifications('ADMIN', { notifications: [odd, ...base] });
    const titles = cardTitles(mounted.container);
    expect(titles).toContain('Goal tracking alerts');
    expect(titles.indexOf('Goal tracking alerts')).toBeGreaterThan(titles.indexOf('System alerts'));
  });

  it('renders the empty state when the server returns no alerts', async () => {
    const { mounted } = await openNotifications('USER', { notifications: [] });
    expect(hasText(mounted.container, 'No notification alerts are available for your account yet.')).toBe(true);
    expect(keysIn(mounted.container)).toEqual([]);
  });

  it('only alerts that carry a threshold render a threshold box', async () => {
    const { mounted } = await openNotifications('USER');
    expect(control(row(mounted.container, 'budget_threshold'), 'Budget threshold threshold').value).toBe('80');
    expect(row(mounted.container, 'large_transaction').querySelector('input[type="number"]')).toBeNull();
  });
});

describe('Notifications section: editing one alert', () => {
  it('toggling one alert PATCHes only that alert with only the changed field', async () => {
    const { backend, state, mounted } = await openNotifications();
    const target = row(mounted.container, 'budget_threshold');
    expect(saveButtons(mounted.container)).toHaveLength(1); // one Save for the whole page
    expect(saveButton(mounted.container)?.disabled).toBe(true);
    await toggle(checkboxByAria(target, 'Budget threshold active'));
    expect(saveButton(mounted.container)?.disabled).toBe(false);
    // The other alerts are untouched and still pristine.
    expect(hasText(mounted.container, '1 unsaved change')).toBe(true);

    await clickButton(mounted.container, SAVE);
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    const patches = backend.requests.filter((r) => r.method === 'PATCH');
    expect(patches).toHaveLength(1);
    expect(patches[0].pathname).toBe(`${PATH}/budget_threshold`);
    expect(jsonBody(patches[0])).toEqual({ enabled: false });
    expect(state.notifications.find((n) => n.alertKey === 'budget_threshold')?.enabled).toBe(false);
    expect(state.notifications.find((n) => n.alertKey === 'bill_due')?.enabled).toBe(true);
    expect(toastText(mounted.container)).toContain('"Budget threshold" alert saved.');
    expect(toastType(mounted.container)).toBe('success');
    expect(checkboxByAria(row(mounted.container, 'budget_threshold'), 'Budget threshold active').checked).toBe(false);
    expect(saveButton(mounted.container)?.disabled).toBe(true);
    expect(backend.find(PATH, 'GET')).toHaveLength(1); // the list is updated in place, not refetched
  });

  it('sends several changed fields together, with typed values', async () => {
    const { backend, mounted } = await openNotifications();
    const target = row(mounted.container, 'bill_due');
    await typeInto(control(target, 'Bill due reminder threshold'), '7');
    await chooseOption(select(target, 'Bill due reminder frequency'), 'WEEKLY');
    await toggle(checkboxByAria(target, 'Bill due reminder email'));
    await typeInto(control(target, 'Bill due reminder quiet hours start'), '22:00');
    await typeInto(control(target, 'Bill due reminder quiet hours end'), '07:30');
    await clickButton(mounted.container, SAVE);
    await settle(backend);

    const [patch] = backend.requests.filter((r) => r.method === 'PATCH');
    expect(patch.pathname).toBe(`${PATH}/bill_due`);
    expect(jsonBody(patch)).toEqual({
      thresholdValue: 7,
      frequency: 'WEEKLY',
      emailEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:30',
    });
  });

  it('Cancel reverts every edit and sends nothing', async () => {
    const { backend, mounted } = await openNotifications();
    const target = row(mounted.container, 'budget_threshold');
    await toggle(checkboxByAria(target, 'Budget threshold in-app'));
    await clickButton(mounted.container, 'Cancel');
    expect(checkboxByAria(row(mounted.container, 'budget_threshold'), 'Budget threshold in-app').checked).toBe(true);
    await settle(backend);
    expect(backend.requests.filter((r) => r.method === 'PATCH')).toEqual([]);
  });

  it('rejects a bad threshold or quiet-hour value client-side and blocks Save', async () => {
    const { backend, mounted } = await openNotifications();
    const target = row(mounted.container, 'budget_threshold');
    for (const bad of ['-5', '12.345', '']) {
      await typeInto(control(target, 'Budget threshold threshold'), bad);
      expect(hasText(row(mounted.container, 'budget_threshold'), 'Enter a number of 0 or more with at most 2 decimals.')).toBe(true);
      expect(saveButton(mounted.container)?.disabled).toBe(true);
    }
    await typeInto(control(target, 'Budget threshold threshold'), '95.5');
    expect(saveButton(mounted.container)?.disabled).toBe(false);
    await settle(backend);
    expect(backend.requests.filter((r) => r.method === 'PATCH')).toEqual([]);
  });
});

describe('Notifications section: server failures', () => {
  it('a 500 shows an error toast, keeps the draft, and does not corrupt the cached list', async () => {
    const { backend, state, mounted } = await openNotifications();
    const original = JSON.parse(JSON.stringify(state.notifications)) as unknown;
    backend.setRoute(`PATCH ${PATH}/budget_threshold`, () =>
      errorResponse(500, 'stack trace: java.lang.NullPointerException', `${PATH}/budget_threshold`),
    );
    const target = row(mounted.container, 'budget_threshold');
    await toggle(checkboxByAria(target, 'Budget threshold active'));
    await clickButton(mounted.container, SAVE);
    await waitFor(() => toastText(mounted.container), 'error toast');
    await settle(backend);

    expect(toastType(mounted.container)).toBe('error');
    expect(toastText(mounted.container)).not.toContain('NullPointerException');
    // The query cache still holds exactly what the server last said; the row keeps the unsaved draft.
    expect(mounted.client.getQueryData(['me', 'notification-preferences'])).toEqual(original);
    expect(keysIn(mounted.container)).toEqual(['budget_threshold', 'bill_due', 'large_transaction']);
    expect(checkboxByAria(row(mounted.container, 'budget_threshold'), 'Budget threshold active').checked).toBe(false);
    expect(saveButton(mounted.container)?.disabled).toBe(false);

    // Cancel returns to the server's value, and the other rows were never affected.
    await clickButton(mounted.container, 'Cancel');
    expect(checkboxByAria(row(mounted.container, 'budget_threshold'), 'Budget threshold active').checked).toBe(true);
    expect(checkboxByAria(row(mounted.container, 'bill_due'), 'Bill due reminder active').checked).toBe(true);
  });

  it('a 404 for an alert the server no longer exposes shows an error and leaves the list intact', async () => {
    const { backend, mounted } = await openNotifications();
    backend.setRoute(`PATCH ${PATH}/large_transaction`, () =>
      errorResponse(404, 'Alert not found', `${PATH}/large_transaction`),
    );
    const target = row(mounted.container, 'large_transaction');
    await toggle(checkboxByAria(target, 'Large transaction email'));
    await clickButton(mounted.container, SAVE);
    await waitFor(() => toastText(mounted.container), 'error toast');
    expect(toastType(mounted.container)).toBe('error');
    expect(keysIn(mounted.container)).toHaveLength(3);
  });

  it('a partial failure saves the other alerts and keeps only the failed draft', async () => {
    const { backend, state, mounted } = await openNotifications();
    backend.setRoute(`PATCH ${PATH}/bill_due`, () => errorResponse(500, 'x', `${PATH}/bill_due`));
    await toggle(checkboxByAria(row(mounted.container, 'bill_due'), 'Bill due reminder in-app'));
    await toggle(checkboxByAria(row(mounted.container, 'budget_threshold'), 'Budget threshold email'));
    await clickButton(mounted.container, SAVE);
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    expect(toastType(mounted.container)).toBe('error');
    expect(toastText(mounted.container)).toContain('1 saved, 1 not saved.');
    expect(state.notifications.find((n) => n.alertKey === 'budget_threshold')?.emailEnabled).toBe(true);
    expect(checkboxByAria(row(mounted.container, 'bill_due'), 'Bill due reminder in-app').checked).toBe(false);
    expect(hasText(mounted.container, '1 unsaved change')).toBe(true);
    expect(saveButton(mounted.container)?.disabled).toBe(false);
  });
});
