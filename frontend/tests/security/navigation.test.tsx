// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { AppHeader } from '../../src/components/layout/AppHeader';
import { DashboardPage } from '../../src/features/dashboard/DashboardPage';
import { TransactionsPage } from '../../src/features/transactions/TransactionsPage';
import {
  INBOX_QUIET,
  accountButton,
  accountLabels,
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  linkHrefs,
  moreLabels,
  openAccountMenu,
  openMore,
  primaryLabels,
  renderWithProviders,
  settle,
  stubViewport,
  textOf,
  utilityLabels,
  waitFor,
} from './helpers';

afterEach(cleanup);

const PRIMARY = ['Dashboard', 'Budget', 'Transactions', 'Credit Cards', 'Investments'];

/** What the phone bar shows: the primary links it does not hide, then More. */
function mobileTabLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('nav[aria-label="Primary"] .nav-slot:not(.nav-wide-only)')).map(
    (slot) => slot.querySelector('.nav-label')?.textContent ?? '',
  );
}

describe('Navigation', () => {
  it('USER sees the household sections and no assistant, on desktop and in the mobile More sheet', async () => {
    const backend = installBackend({ me: 'USER' });
    const desktop = await renderWithProviders(<AppHeader />, { path: '/' });
    await waitFor(() => primaryLabels(desktop.container).length > 0, 'nav items after /me');
    await settle(backend);

    expect(primaryLabels(desktop.container)).toEqual(PRIMARY);
    // USER may open Settings for their own account; the assistant stays ADMIN-only.
    expect(await accountLabels(desktop.container)).toEqual(['Profile', 'Account settings']);
    expect(await utilityLabels(desktop.container)).not.toContain('Assistant');
    await openMore(desktop.container);
    expect(textOf(desktop.container, 'Assistant')).toBeNull();
    await desktop.unmount();

    stubViewport(390);
    const { container } = await renderWithProviders(<AppHeader />, { path: '/' });
    await waitFor(() => primaryLabels(container).length > 0, 'nav items after /me');
    await settle(backend);
    expect(mobileTabLabels(container)).toEqual(['Dashboard', 'Budget', 'Transactions', 'More']);

    const sheet = await moreLabels(container);
    const sheetHrefs = linkHrefs(container);
    expect(sheet).toContain('Insights');
    expect(sheet).toContain('Investments');
    expect(sheet).not.toContain('Assistant');
    expect(hasText(container, 'Assistant')).toBe(false);
    expect(sheet).not.toContain('Import & sources');
    expect(sheetHrefs).not.toContain('/transactions?tab=sources');

    const account = await accountLabels(container);
    expect(account).toContain('Account settings');
    expect(account).not.toContain('Household settings');
    expect(hasText(container, 'Household')).toBe(false);
    expect(linkHrefs(container)).toContain('/settings?section=preferences');
    expect(linkHrefs(container)).not.toContain('/settings?section=household');
    expect([...sheetHrefs, ...linkHrefs(container)]).not.toContain('/assistant');
  });

  it('ADMIN sees every section including the assistant and household settings', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderWithProviders(<AppHeader />, { path: '/' });
    await waitFor(() => primaryLabels(container).length > 0, 'nav items after /me');
    await settle(backend);

    expect(primaryLabels(container)).toEqual(PRIMARY);
    expect(await utilityLabels(container)).toEqual(['Assistant', 'Profile', 'Account settings', 'Household settings']);

    const sheet = await moreLabels(container);
    const sheetHrefs = linkHrefs(container);
    expect(sheet).toEqual(expect.arrayContaining(['Insights', 'Assistant', 'Import & sources']));
    await openAccountMenu(container);
    expect([...sheetHrefs, ...linkHrefs(container)]).toEqual(expect.arrayContaining(['/settings?section=household', '/assistant']));
  });

  it.each(['USER', 'ADMIN'])('%s can add a transaction from the header and the mobile FAB', async (role) => {
    const backend = installBackend({ me: role });
    const { container } = await renderWithProviders(<AppHeader />, { path: '/' });
    await waitFor(() => findButton(container, 'Add Income / Expense'), 'add button');
    await settle(backend);
    expect(container.querySelector('button[aria-label="Add income / expense"]')).not.toBeNull();
  });

  it('shows nothing role-gated for an unrecognised role', async () => {
    const backend = installBackend({ me: 'SUPERUSER' });
    const { container } = await renderWithProviders(<AppHeader />, { path: '/' });
    await waitFor(() => accountButton(container), 'nav shell');
    await settle(backend);
    expect(primaryLabels(container)).toEqual([]);
    expect(await utilityLabels(container)).toEqual([]);
    expect(findButton(container, 'Add Income / Expense')).toBeNull();
    expect(container.querySelector('button[aria-label="Add income / expense"]')).toBeNull();
    expect(backend.requests.map((request) => request.pathname)).toEqual(['/api/v1/auth/me']);
  });
});

describe('Dashboard shortcuts', () => {
  const ATTENTION = { needsReviewCount: 2, pendingDuplicatesCount: 1, totalActionable: 3, mailboxAttentionCount: 2 };

  it('USER gets no mailbox shortcut even when the inbox reports mailbox issues', async () => {
    const backend = installBackend({ me: 'USER', fixtures: { '/api/v1/inbox/summary': ATTENTION } });
    const { container } = await renderWithProviders(<DashboardPage />, { path: '/' });
    await waitFor(() => hasText(container, 'Transactions to review'), 'attention list');
    await settle(backend);

    expect(linkHrefs(container)).not.toContain('/transactions?tab=sources');
    expect(textOf(container, 'Open')).toBeNull();
    expect(hasText(container, 'Mailbox')).toBe(false);
    // Shortcuts the role may use are still offered.
    expect(linkHrefs(container)).toContain('/transactions?tab=review');
    expect(textOf(container, 'Ask why')).toBeNull();
    expect(findButton(container, 'Add expense')).not.toBeNull();
    expect(backend.adminOnly()).toEqual([]);
  });

  it('ADMIN gets the mailbox shortcut and Ask why', async () => {
    const backend = installBackend({ me: 'ADMIN', fixtures: { '/api/v1/inbox/summary': ATTENTION } });
    const { container } = await renderWithProviders(<DashboardPage />, { path: '/' });
    await waitFor(() => hasText(container, 'Mailbox needs attention'), 'attention list');
    await settle(backend);

    expect(linkHrefs(container)).toContain('/transactions?tab=sources');
    expect(textOf(container, 'Open')).not.toBeNull();
    const mailbox = textOf(container, 'Mailbox needs attention')?.closest('li');
    expect(mailbox?.querySelector('.att-count')?.textContent).toBe('2');
    expect(findButton(container, 'Ask why')).not.toBeNull();
  });

  it('no attention rows appear when nothing needs attention', async () => {
    const backend = installBackend({ me: 'ADMIN', fixtures: { '/api/v1/inbox/summary': INBOX_QUIET } });
    const { container } = await renderWithProviders(<DashboardPage />, { path: '/' });
    await waitFor(() => hasText(container, 'Nothing needs your attention'), 'attention list');
    await settle(backend);
    expect(hasText(container, 'Transactions to review')).toBe(false);
  });
});

describe('Transactions tabs', () => {
  function tabLabels(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent?.trim() ?? '');
  }

  it('USER has no Import & Sources tab and ?tab=sources falls back to the ledger', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderWithProviders(<TransactionsPage />, { path: '/transactions?tab=sources' });
    await waitFor(() => hasText(mounted.container, 'Search & Filter Ledger'), 'ledger');
    await settle(backend);

    expect(tabLabels(mounted.container)).toEqual(['All Transactions', 'Needs Review & Duplicates']);
    expect(hasText(mounted.container, 'Import & Sources')).toBe(false);
    expect(hasText(mounted.container, 'Step 1 · Multi-Format Statement Engine')).toBe(false);
    const selected = mounted.container.querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.textContent?.trim()).toBe('All Transactions');
    expect(backend.adminOnly()).toEqual([]);
  });

  it('USER cannot switch to sources by clicking; the review tab works', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderWithProviders(<TransactionsPage />, { path: '/transactions' });
    await waitFor(() => hasText(mounted.container, 'Search & Filter Ledger'), 'ledger');
    await clickButton(mounted.container, 'Needs Review & Duplicates');
    await waitFor(() => hasText(mounted.container, 'Duplicate Candidates (0)'), 'review tab');
    await settle(backend);
    expect(backend.adminOnly()).toEqual([]);
  });

  it('ADMIN sees Import & Sources and can open it', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const mounted = await renderWithProviders(<TransactionsPage />, { path: '/transactions' });
    await waitFor(() => hasText(mounted.container, 'Search & Filter Ledger'), 'ledger');
    expect(tabLabels(mounted.container)).toEqual([
      'All Transactions',
      'Needs Review & Duplicates',
      'Import & Sources',
    ]);
    await clickButton(mounted.container, 'Import & Sources');
    await waitFor(() => hasText(mounted.container, 'Step 1 · Multi-Format Statement Engine'), 'sources tab');
    await settle(backend);
    expect(backend.find('/api/v1/mailbox/status').length).toBeGreaterThan(0);
    expect(backend.find('/api/v1/import/batches').length).toBeGreaterThan(0);
  });

  it('ADMIN opening ?tab=sources directly lands on the sources tab', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const mounted = await renderWithProviders(<TransactionsPage />, { path: '/transactions?tab=sources' });
    await waitFor(() => hasText(mounted.container, 'Step 1 · Multi-Format Statement Engine'), 'sources tab');
    await settle(backend);
  });
});
