// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AssistantProvider } from '../src/context/AssistantContext';
import { LedgerPanel } from '../src/features/transactions/LedgerPanel';
import * as txApi from '../src/services/api/transactions';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Test harness: these tests render the panels without an AuthProvider; supply an authenticated admin session.
vi.mock('../src/context/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('../src/context/AuthContext')>('../src/context/AuthContext');
  return {
    ...actual,
    useAuth: () => ({
      status: 'authenticated' as const,
      user: { id: 'u-admin', name: 'Admin', email: 'admin@example.test', role: 'ADMIN' as const },
      sessionExpired: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      refreshSession: vi.fn(),
    }),
  };
});

vi.mock('../src/services/api/transactions', async () => {
  const actual = await vi.importActual<typeof import('../src/services/api/transactions')>(
    '../src/services/api/transactions',
  );
  return {
    ...actual,
    loadTransactionsView: vi.fn().mockResolvedValue({
      transactions: [
        {
          id: 'tx-1',
          txDate: '2026-12-10 12:00:00',
          amount: 450,
          type: 'EXPENSE',
          merchant: 'Swiggy',
          status: 'NEEDS_REVIEW',
          source: 'GMAIL_SYNC',
        },
        {
          id: 'tx-2',
          txDate: '2026-12-11 14:00:00',
          amount: 1200,
          type: 'EXPENSE',
          merchant: 'Amazon',
          status: 'CONFIRMED',
          source: 'MANUAL',
        },
      ],
      categories: [{ id: 'cat-food', name: 'Food' }],
      persons: [{ id: 'P01', name: 'Alex', monthlyIncome: 50000 }],
      accounts: [{ id: 'A01', name: 'HDFC', institution: 'HDFC', accountType: 'BANK' }],
    }),
    bulkTransactions: vi.fn().mockResolvedValue({ updated: 2, action: 'CONFIRM' }),
    searchTransactions: vi.fn().mockResolvedValue([]),
  };
});

async function flushUi(ms = 35) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

describe('LedgerPanel Select All & Bulk Actions', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.clearAllMocks();
  });

  async function renderLedger(path = '/transactions') {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[path]}>
            <AssistantProvider>
              <LedgerPanel />
            </AssistantProvider>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    await flushUi();
  }

  const click = async (element: Element | null | undefined) => {
    expect(element).toBeTruthy();
    await act(async () => {
      (element as HTMLElement).click();
    });
    await flushUi();
  };
  const button = (name: string, scope: ParentNode = container) =>
    Array.from(scope.querySelectorAll('button')).find((b) => b.textContent?.trim() === name);
  const selectAll = () => container.querySelector('input[aria-label="Select all rows shown"]');

  it('selects the rows shown and triggers bulk Confirm with exactly those ids', async () => {
    await renderLedger();
    await click(selectAll());
    expect(container.textContent).toContain('2 selected (of 2 shown)');

    await click(button('Confirm', container.querySelector('.bulk-bar')!));
    // Newest first is the default order.
    expect(txApi.bulkTransactions).toHaveBeenCalledWith({
      transactionIds: ['tx-2', 'tx-1'],
      action: 'CONFIRM',
    });
    expect(container.querySelector('.bulk-bar')).toBeNull();
  });

  it('never carries a selection, or a bulk action, over to rows a filter has hidden', async () => {
    vi.mocked(txApi.searchTransactions).mockResolvedValue([
      { id: 'tx-2', txDate: '2026-12-11 14:00:00', amount: 1200, type: 'EXPENSE', merchant: 'Amazon', status: 'CONFIRMED' },
    ]);
    await renderLedger();
    await click(selectAll());

    const search = container.querySelector('input[aria-label="Filter by merchant or notes"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(search, 'Amazon');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await flushUi();

    expect(container.textContent).not.toContain('Swiggy');
    expect(container.querySelector('.bulk-bar')).toBeNull();

    await click(selectAll());
    expect(container.textContent).toContain('1 selected (of 1 shown)');
    await click(button('Delete', container.querySelector('.bulk-bar')!));
    await click(button('Delete Selected'));
    expect(txApi.bulkTransactions).toHaveBeenCalledWith({ transactionIds: ['tx-2'], action: 'DELETE' });
  });

  it('pages 50 rows at a time, keeps the selection to the page, and says when the 200 cap is reached', async () => {
    const many = Array.from({ length: 200 }, (_, i) => ({
      id: `tx-${i}`,
      txDate: '2026-12-10 12:00:00',
      amount: i + 1,
      type: 'EXPENSE',
      merchant: `Shop ${i}`,
      status: 'CONFIRMED',
    }));
    vi.mocked(txApi.loadTransactionsView).mockResolvedValueOnce({
      transactions: many,
      categories: [],
      persons: [],
      accounts: [],
    });
    await renderLedger();
    expect(container.textContent).toContain('Showing the latest 200 transactions');
    expect(container.textContent).toContain('1–50 of 200 loaded');

    await click(selectAll());
    expect(container.textContent).toContain('50 selected (of 50 shown)');
    await click(button('Next'));
    expect(container.querySelector('.bulk-bar')).toBeNull();
  });
});
