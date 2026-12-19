// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { localDateISO } from '../../src/lib/format/localDate';
import {
  accountButton,
  accountLabels,
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  moreButton,
  moreLabels,
  openAccountMenu,
  openMore,
  renderApp,
  settle,
  sleep,
  stubViewport,
  typeInto,
  waitFor,
} from '../security/helpers';

afterEach(cleanup);

const INBOX = { needsReviewCount: 2, pendingDuplicatesCount: 1, totalActionable: 3, mailboxAttentionCount: 0 };

async function open(path: string, me = 'ADMIN', inbox: typeof INBOX | undefined = undefined) {
  const backend = installBackend({ me, fixtures: inbox ? { '/api/v1/inbox/summary': inbox } : {} });
  const mounted = await renderApp(path);
  await waitFor(() => accountButton(mounted.container), 'shell');
  await settle(backend);
  return { backend, ...mounted };
}

const q = <T extends Element = HTMLElement>(container: HTMLElement, selector: string) =>
  container.querySelector<T & HTMLElement>(selector);

async function click(element: HTMLElement | null) {
  if (!element) throw new Error('nothing to click');
  await act(async () => {
    element.click();
  });
}

async function press(key: string, target: EventTarget = window) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

const current = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('nav[aria-label="Primary"] [aria-current]')).map(
    (element) => element.querySelector('.nav-label')?.textContent ?? element.textContent,
  );

describe('primary navigation', () => {
  it('has one navigation, in order, with the tab-aware current item', async () => {
    const { container } = await open('/planning?tab=budgets');
    expect(container.querySelectorAll('nav')).toHaveLength(1);
    expect(Array.from(container.querySelectorAll('nav .nav-label')).map((el) => el.textContent)).toEqual([
      'Dashboard', 'Budget', 'Transactions', 'Credit Cards', 'Investments', 'More',
    ]);
    expect(current(container)).toEqual(['Budget']);
  });

  it('marks the section of a tabbed page in the bar, and the page itself inside More', async () => {
    const { container } = await open('/planning?tab=goals');
    expect(current(container)).toEqual(['Budget']);
    expect(q(container, '.nav-slot-budget a')?.getAttribute('aria-current')).toBe('true');
    expect(moreButton(container)?.getAttribute('aria-current')).toBeNull();
    await openMore(container);
    expect(q(container, '.more-disclosure a[aria-current="page"]')?.textContent).toBe('Goals');
  });

  it('marks More for a destination with no section in the bar', async () => {
    const { container } = await open('/insights');
    expect(moreButton(container)?.getAttribute('aria-current')).toBe('true');
  });

  it('badges Transactions with review plus duplicates and names it for assistive technology', async () => {
    const { container } = await open('/', 'ADMIN', INBOX);
    const link = q(container, '.nav-slot-transactions a')!;
    expect(link.querySelector('[aria-hidden="true"].nav-badge, .nav-badge [aria-hidden="true"]')?.textContent).toBe('3');
    expect(link.querySelector('.sr-only')?.textContent).toBe(', 3 to review');
  });

  it('caps the badge at 99+ and hides it at zero', async () => {
    const many = await open('/', 'USER', { ...INBOX, needsReviewCount: 150 });
    expect(q(many.container, '.nav-slot-transactions .nav-badge')?.firstChild?.textContent).toBe('99+');
    await cleanup();
    const none = await open('/', 'USER');
    expect(q(none.container, '.nav-badge')).toBeNull();
  });

  it('groups More as Money, Plan and Analyse, with no admin entries for USER', async () => {
    const admin = await open('/');
    expect(await moreLabels(admin.container)).toEqual([
      'Accounts & net worth', 'Review', 'Import & sources', 'Bills & subscriptions', 'Goals', 'Insights', 'Assistant',
    ]);
    expect(Array.from(admin.container.querySelectorAll('.more-disclosure h2')).map((h) => h.textContent)).toEqual([
      'Money', 'Plan', 'Analyse',
    ]);
    await cleanup();
    const user = await open('/', 'USER');
    expect(await moreLabels(user.container)).toEqual([
      'Accounts & net worth', 'Review', 'Bills & subscriptions', 'Goals', 'Insights',
    ]);
  });

  it('the popover is not a menu; Escape closes it and returns focus, and leaving it closes it', async () => {
    const { container } = await open('/');
    await openMore(container);
    const trigger = moreButton(container)!;
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.nextElementSibling?.id).toBe(trigger.getAttribute('aria-controls'));
    expect(q(container, '[role="menu"], [role="dialog"]')).toBeNull();
    await press('Escape');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    await openMore(container);
    await act(async () => {
      q(container, '.brand')!.focus();
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('on a phone More is a modal sheet: first link focused, background inert, theme inside', async () => {
    stubViewport(360);
    const { container } = await open('/');
    await openMore(container);
    const dialog = q(container, '[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(container.querySelector(`#${CSS_escape(dialog.getAttribute('aria-labelledby')!)}`)?.textContent).toBe('More');
    expect((document.activeElement as HTMLElement).textContent).toBe('Credit Cards');
    expect(q(container, 'main')?.hasAttribute('inert')).toBe(true);
    expect(q(container, '.header-actions')?.hasAttribute('inert')).toBe(true);
    expect(findButton(dialog, 'Close')).not.toBeNull();
    expect(findButton(dialog, 'System')).not.toBeNull();

    await press('Escape');
    expect(q(container, '[role="dialog"]')).toBeNull();
    expect(q(container, 'main')?.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(moreButton(container));
  });
});

/** jsdom has no `CSS.escape`; React ids contain characters a selector must escape. */
function CSS_escape(id: string): string {
  return id.replace(/[^\w-]/g, (c) => `\\${c}`);
}

describe('profile menu', () => {
  it('shows name, email, role, the settings links, theme and sign out', async () => {
    const { container } = await open('/');
    expect(accountButton(container)?.getAttribute('aria-label')).toBe('Account menu, Adam Admin, AA');
    expect(accountButton(container)?.textContent).toBe('AA');
    expect(await accountLabels(container)).toEqual(['Profile', 'Account settings', 'Household settings']);
    const panel = q(container, '.profile-disclosure')!;
    expect(panel.textContent).toContain('adam@example.test');
    expect(q(panel, '.role-badge')?.textContent).toBe('Admin');
    expect(Array.from(panel.querySelectorAll('[role="group"][aria-label="Theme"] button')).map((b) => b.textContent)).toEqual([
      'Light', 'Dark', 'System',
    ]);
    expect(findButton(panel, 'Sign out')).not.toBeNull();
  });

  it('saves the chosen theme as the preference', async () => {
    const { container, backend } = await open('/', 'USER');
    await openAccountMenu(container);
    await clickButton(q(container, '.profile-disclosure')!, 'Dark');
    await settle(backend);
    expect(backend.find('/api/v1/me/preferences', 'PATCH').map((r) => r.body)).toEqual([JSON.stringify({ theme: 'dark' })]);
  });

  it('only one of the two menus is open at a time', async () => {
    const { container } = await open('/');
    await openMore(container);
    await openAccountMenu(container);
    expect(moreButton(container)?.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('route changes', () => {
  it('sets the title, focuses the new heading and announces the page', async () => {
    const { container, backend } = await open('/', 'USER');
    expect(document.title).toBe('Dashboard · FinanceTracker.AI');
    await click(q(container, '.nav-slot-investments a'));
    await waitFor(() => document.activeElement?.tagName === 'H1', 'heading focus');
    await settle(backend);
    expect(document.title).toBe('Investments · FinanceTracker.AI');
    expect(q(container, '.route-announcer')?.textContent).toBe('Investments');
  });

  it('leaves focus on a tab switched inside the page', async () => {
    const { container, backend } = await open('/planning', 'USER');
    const tab = await waitFor(() => findButton(container, 'Goals'), 'tab');
    await act(async () => {
      tab.focus();
      tab.click();
    });
    await settle(backend);
    await sleep(20);
    expect(document.activeElement).toBe(tab);
    expect(document.title).toBe('Goals · FinanceTracker.AI');
  });

  it('the skip link is the first focusable element and moves focus to main', async () => {
    const { container } = await open('/', 'USER');
    const first = q<HTMLAnchorElement>(container, 'a[href], button, input, select')!;
    expect(first.textContent).toBe('Skip to content');
    await click(first);
    expect(document.activeElement).toBe(q(container, 'main#main'));
  });
});

describe('add and assistant', () => {
  it('there is one header Add; at lg its label is short and its name stays full', async () => {
    stubViewport(1100);
    const { container } = await open('/transactions', 'USER');
    const buttons = container.querySelectorAll('header button[aria-label="Add income / expense"]');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toBe('Add');
  });

  it('quick add offers all five types, defaults to the local date and reports errors inline', async () => {
    const { container, backend } = await open('/transactions', 'USER');
    await click(q(container, '.add-cta'));
    await settle(backend);
    const dialog = q(container, '[role="dialog"]')!;
    const group = q(dialog, '[role="group"][aria-label="Type"]')!;
    expect(group.querySelector('[aria-pressed="true"]')?.textContent).toBe('Expense');
    expect(q<HTMLInputElement>(dialog, 'input[type="date"]')?.value).toBe(localDateISO());
    await clickButton(dialog, 'Other type');
    expect(Array.from(dialog.querySelectorAll('.menu-item')).map((b) => b.textContent)).toEqual([
      'Transfer', 'Refund', 'Investment',
    ]);
    await press('Escape', q(dialog, '.menu-item')!);

    await clickButton(dialog, 'Save Transaction');
    const amount = q<HTMLInputElement>(dialog, 'input[type="number"]')!;
    await waitFor(() => amount.getAttribute('aria-invalid') === 'true', 'inline error');
    expect(document.activeElement).toBe(amount);
    const describedBy = amount.getAttribute('aria-describedby')!;
    expect(dialog.querySelector(`#${CSS_escape(describedBy)}`)?.textContent).toBe('Amount is required');
    expect(backend.find('/api/v1/transactions', 'POST')).toEqual([]);

    await typeInto(amount, '250');
    await clickButton(group, 'Income');
    await clickButton(dialog, 'Save Transaction');
    await waitFor(() => hasText(container, 'Transaction recorded.'), 'toast');
    const [post] = backend.find('/api/v1/transactions', 'POST');
    expect(JSON.parse(post.body!)).toMatchObject({ amount: 250, type: 'INCOME', txDate: `${localDateISO()}T12:00:00` });
    expect(q(container, '[role="dialog"]')).toBeNull();
  });

  it('the assistant launcher toggles its name; USER has none', async () => {
    const admin = await open('/transactions');
    const launcher = q<HTMLButtonElement>(admin.container, '.chat-launcher')!;
    expect(launcher.getAttribute('aria-label')).toBe('Open assistant');
    await click(launcher);
    await settle(admin.backend);
    expect(launcher.getAttribute('aria-label')).toBe('Close assistant');
    expect(launcher.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Chat message');
    await press('Escape');
    expect(q(admin.container, '[role="dialog"]')).toBeNull();
    await cleanup();
    const user = await open('/transactions', 'USER');
    expect(q(user.container, '.chat-launcher')).toBeNull();
  });
});
