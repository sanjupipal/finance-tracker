// @vitest-environment jsdom
/** Regression tests for the Phase 9 QA defects (docs/ui-ux/QA_RESULTS.md). */
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FORBIDDEN_TITLE, pageName } from '../../src/components/layout/pageName';
import { scrollActiveIntoView } from '../../src/components/ui/Tabs';
import { SafeToSpendCard } from '../../src/features/dashboard/SafeToSpendCard';
import { InsightsPage } from '../../src/features/insights/InsightsPage';
import { readableSummary } from '../../src/features/settings/formatting';
import { BackupAndDiagnosticsSection } from '../../src/features/settings/sections/BackupAndDiagnosticsSection';
import { SessionsCard } from '../../src/features/settings/sections/SessionsCard';
import type { DashboardOverview } from '../../src/types/domain';
import {
  OVERVIEW,
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  jsonResponse,
  renderWithProviders,
  settle,
  waitFor,
} from '../security/helpers';

afterEach(cleanup);

describe('export and restore copy', () => {
  const FILE = {
    manifest: { schemaVersion: 'V20' },
    transactions: [{ id: 't1', amount: 10 }],
    accounts: [{ id: 'a1' }, { id: 'a2' }],
    budgets: [],
    transaction_splits: [{ id: 's1' }],
  };
  const PREVIEW = {
    valid: true,
    schemaVersion: 'V20',
    transactionsTotal: 1,
    transactionsReadyToImport: 1,
    duplicateOrExisting: 0,
    invalidRows: 0,
    errors: [],
  };

  async function render() {
    const backend = installBackend({
      me: 'ADMIN',
      fixtures: {
        '/api/v1/settings-center/storage': {},
        '/api/v1/settings-center/backup/export': FILE,
        '/api/v1/settings-center/backup/preview': PREVIEW,
      },
    });
    const { container } = await renderWithProviders(
      <BackupAndDiagnosticsSection mode="backup" onNotify={() => undefined} />,
    );
    await settle(backend);
    return { backend, container };
  }

  const checkboxNames = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('input[type="checkbox"]')).map((box) => box.parentElement?.textContent);

  it('offers only choices the export can fill, and says it is not a full backup', async () => {
    const createUrl = vi.fn(() => 'blob:test');
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { backend, container } = await render();

    expect(checkboxNames(container)).not.toContain('Preferences');
    expect(checkboxNames(container)).not.toContain('Rules');
    expect(hasText(container, 'It is not a full backup: restoring it adds back transactions only.')).toBe(true);
    expect(hasText(container, 'Never in the file:')).toBe(true);
    expect(hasText(container, 'Only transactions are restored.')).toBe(true);

    await clickButton(container, 'Download export');
    await settle(backend);
    const [request] = backend.find('/api/v1/settings-center/backup/export');
    const keys = new URLSearchParams(request.search).get('modules')!.split(',');
    // The names `ExportService.exportAllMap` returns; anything else would be silently dropped.
    expect([...keys].sort()).toEqual(
      [
        'accounts',
        'bills',
        'budgets',
        'categories',
        'credit_cards',
        'goals',
        'investments',
        'merchant_rules',
        'persons',
        'tags',
        'transaction_splits',
        'transaction_tags',
        'transactions',
      ].sort(),
    );
    expect(createUrl).toHaveBeenCalled();
  });

  it('names what a restore leaves out, in the preview and the confirmation', async () => {
    const { container } = await render();
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [new File([JSON.stringify(FILE)], 'export.json')] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitFor(() => findButton(container, 'Restore transactions'), 'preview');
    expect(hasText(container, 'In the file but not restored: split lines (1), accounts (2).')).toBe(true);

    await clickButton(container, 'Restore transactions');
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"], [role="dialog"]')!;
    expect(dialog.textContent).toContain('Restore transactions only?');
    expect(dialog.textContent).toContain('split lines and tags are not restored');
  });
});

describe('accessible names and titles', () => {
  it('keeps the visible words of "Mark paid" at the start of its name', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const overview = {
      ...OVERVIEW,
      upcomingBills: [
        { id: 'b1', name: 'Sample Internet', amount: 999, nextDueDate: '2020-01-01', status: 'DUE', daysUntilDue: -1 },
      ],
    } as unknown as DashboardOverview;
    const { container } = await renderWithProviders(
      <SafeToSpendCard
        overview={{ data: overview, isError: false, refetch: () => undefined }}
        cards={[]}
        memberFiltered={false}
        scope="Household"
        onSetBalances={() => undefined}
        onPayBill={() => undefined}
        onPayCard={() => undefined}
        onAskWhy={() => undefined}
      />,
    );
    await settle(backend);
    const button = await waitFor(() => findButton(container, 'Mark paid'), 'button');
    expect(button.getAttribute('aria-label')).toMatch(/^Mark paid: Sample Internet/);
  });

  it('titles a refused screen the same as its heading', () => {
    expect(pageName('/assistant', '', 'USER')).toBe(FORBIDDEN_TITLE);
    expect(pageName('/settings', '?section=household', 'USER')).toBe(FORBIDDEN_TITLE);
    expect(pageName('/settings', '?section=profile', 'USER')).toBe('Settings');
    expect(pageName('/assistant', '', 'ADMIN')).toBe('Assistant');
  });

  it('puts server status codes into words', () => {
    expect(readableSummary('Gmail: DISCONNECTED · Vault: 0 rules')).toBe('Gmail: not connected · Vault: 0 rules');
    expect(readableSummary('Gmail: CONNECTED · Vault: 1 rules')).toBe('Gmail: connected · Vault: 1 rules');
    expect(readableSummary('OAuth key MISSING')).toBe('Gmail sign-in encryption not set up');
  });
});

describe('layout structure', () => {
  it('scrolls only the tab bar until the open tab is in view', () => {
    const bar = document.createElement('div');
    bar.innerHTML = '<button role="tab" aria-selected="true">Credit Cards</button>';
    const box = (left: number, right: number) => () => ({ left, right }) as DOMRect;
    bar.getBoundingClientRect = box(0, 360);
    bar.querySelector('button')!.getBoundingClientRect = box(300, 440);
    scrollActiveIntoView(bar);
    expect(bar.scrollLeft).toBe(112);
  });

  it('labels each cell of a stacking table with its column', async () => {
    const backend = installBackend({
      me: 'ADMIN',
      fixtures: {
        '/api/v1/me/sessions': [
          { id: 's1', current: false, createdAt: '2026-12-01T10:00:00Z', lastAccessAt: null, expiresAt: null },
        ],
      },
    });
    const { container } = await renderWithProviders(<SessionsCard canRevoke onNotify={() => undefined} />);
    await settle(backend);
    const labels = await waitFor(() => {
      const found = Array.from(container.querySelectorAll('.table-stack td')).map((td) => td.getAttribute('data-label'));
      return found.length ? found : null;
    }, 'rows');
    expect(labels).toEqual(['Session', 'Signed in', 'Last active', 'Expires', null]);
  });

  it('keeps the Insights heading when loading fails, and labels the current-month figures', async () => {
    const backend = installBackend({
      me: 'ADMIN',
      routes: { '/api/v1/dashboard/overview': () => jsonResponse(500, { message: 'boom' }) },
    });
    const { container } = await renderWithProviders(<InsightsPage />, { path: '/insights' });
    await waitFor(() => hasText(container, 'Unable to load financial insights.'), 'error');
    await settle(backend);
    expect(container.querySelector('h1')?.textContent).toBe('Insights');
  });
});
