// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { Navigation } from '../../src/components/layout/Navigation';
import { DashboardPage } from '../../src/features/dashboard/DashboardPage';
import { TransactionsPage } from '../../src/features/transactions/TransactionsPage';
import {
  INBOX_QUIET,
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  linkHrefs,
  renderWithProviders,
  settle,
  textOf,
  waitFor,
} from './helpers';

afterEach(cleanup);

const PRIMARY = ['Overview', 'Transactions', 'Planning', 'Insights', 'Wealth'];

function desktopNavLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.desktop-nav a')).map((anchor) => anchor.textContent?.trim() ?? '');
}

function utilityLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.nav-utilities a')).map((anchor) => anchor.textContent?.trim() ?? '');
}

function mobileTabLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.mobile-bottom-nav .mobile-tab')).map(
    (button) => button.textContent?.trim() ?? '',
  );
}

function sheetLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.mobile-more-sheet .sheet-link')).map(
    (el) => el.textContent?.replace('→', '').replace('◐', '').trim() ?? '',
  );
}

describe('Navigation', () => {
  it('USER sees the household sections and no assistant, on desktop and in the mobile More sheet', async () => {
    const backend = installBackend({ me: 'USER' });
    const { container } = await renderWithProviders(<Navigation />, { path: '/' });
    await waitFor(() => desktopNavLabels(container).length > 0, 'nav items after /me');
    await settle(backend);

    expect(desktopNavLabels(container)).toEqual(PRIMARY);
    // USER may open Settings for their own account; the assistant stays ADMIN-only.
    expect(utilityLabels(container)).toEqual(['Settings']);
    expect(utilityLabels(container)).not.toContain('Ask AI');
    expect(textOf(container, 'Ask AI')).toBeNull();
    expect(mobileTabLabels(container)).toEqual(['Overview', 'Ledger', 'Plan', 'More']);

    await clickButton(container, 'More');
    const sheet = sheetLabels(container);
    expect(sheet).toContain('Financial Insights');
    expect(sheet).toContain('Investments & Assets');
    expect(sheet).toContain('Settings & Rules');
    expect(linkHrefs(container)).toContain('/settings');
    expect(sheet).not.toContain('AI Financial Assistant');
    expect(hasText(container, 'AI Financial Assistant')).toBe(false);
    expect(linkHrefs(container)).not.toContain('/assistant');
  });

  it('ADMIN sees every section including Ask AI and Settings', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderWithProviders(<Navigation />, { path: '/' });
    await waitFor(() => desktopNavLabels(container).length > 0, 'nav items after /me');
    await settle(backend);

    expect(desktopNavLabels(container)).toEqual(PRIMARY);
    expect(utilityLabels(container)).toEqual(['Ask AI', 'Settings']);

    await clickButton(container, 'More');
    const sheet = sheetLabels(container);
    expect(sheet).toEqual(expect.arrayContaining([
      'Financial Insights',
      'Investments & Assets',
      'AI Financial Assistant',
      'Settings & Rules',
    ]));
    expect(linkHrefs(container)).toEqual(expect.arrayContaining(['/settings', '/assistant']));
  });

  it.each(['USER', 'ADMIN'])('%s can add a transaction from the header and the mobile FAB', async (role) => {
    const backend = installBackend({ me: role });
    const { container } = await renderWithProviders(<Navigation />, { path: '/' });
    await waitFor(() => findButton(container, '+ Add Transaction'), 'add button');
    await settle(backend);
    expect(container.querySelector('button[aria-label="Add transaction"]')).not.toBeNull();
  });

  it('shows nothing role-gated for an unrecognised role', async () => {
    const backend = installBackend({ me: 'SUPERUSER' });
    const { container } = await renderWithProviders(<Navigation />, { path: '/' });
    await waitFor(() => findButton(container, 'Sign out'), 'nav shell');
    await settle(backend);
    expect(desktopNavLabels(container)).toEqual([]);
    expect(utilityLabels(container)).toEqual([]);
    expect(findButton(container, '+ Add Transaction')).toBeNull();
    expect(container.querySelector('button[aria-label="Add transaction"]')).toBeNull();
    expect(backend.requests.map((request) => request.pathname)).toEqual(['/api/v1/auth/me']);
  });
});

describe('Dashboard shortcuts', () => {
  const ATTENTION = { needsReviewCount: 2, pendingDuplicatesCount: 1, totalActionable: 3, mailboxAttentionCount: 2 };

  it('USER gets no mailbox shortcut even when the inbox reports mailbox issues', async () => {
    const backend = installBackend({ me: 'USER', fixtures: { '/api/v1/inbox/summary': ATTENTION } });
    const { container } = await renderWithProviders(<DashboardPage />, { path: '/' });
    await waitFor(() => hasText(container, 'Action Needed'), 'attention banner');
    await settle(backend);

    expect(linkHrefs(container)).not.toContain('/transactions?tab=sources');
    expect(textOf(container, 'Check Mailbox')).toBeNull();
    expect(hasText(container, 'mailbox sync issue')).toBe(false);
    // Shortcuts the role may use are still offered.
    expect(linkHrefs(container)).toContain('/transactions?tab=review');
    expect(textOf(container, 'Ask AI')).toBeNull();
    expect(findButton(container, '+ Add Transaction')).not.toBeNull();
    expect(backend.adminOnly()).toEqual([]);
  });

  it('ADMIN gets the mailbox shortcut and Ask AI', async () => {
    const backend = installBackend({ me: 'ADMIN', fixtures: { '/api/v1/inbox/summary': ATTENTION } });
    const { container } = await renderWithProviders(<DashboardPage />, { path: '/' });
    await waitFor(() => hasText(container, 'Action Needed'), 'attention banner');
    await settle(backend);

    expect(linkHrefs(container)).toContain('/transactions?tab=sources');
    expect(textOf(container, 'Check Mailbox')).not.toBeNull();
    expect(hasText(container, '2 mailbox sync issue(s)')).toBe(true);
    expect(findButton(container, 'Ask AI')).not.toBeNull();
  });

  it('no banner appears when nothing needs attention', async () => {
    const backend = installBackend({ me: 'ADMIN', fixtures: { '/api/v1/inbox/summary': INBOX_QUIET } });
    const { container } = await renderWithProviders(<DashboardPage />, { path: '/' });
    await waitFor(() => hasText(container, 'Financial Overview'), 'overview');
    await settle(backend);
    expect(hasText(container, 'Action Needed')).toBe(false);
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
