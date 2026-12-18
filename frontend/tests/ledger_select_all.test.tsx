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

  it('selects all visible transactions via Select All button and triggers bulk Confirm', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <AssistantProvider>
              <LedgerPanel />
            </AssistantProvider>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    await flushUi();

    const selectAllBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Select All (2)'),
    );
    expect(selectAllBtn).toBeTruthy();

    await act(async () => {
      selectAllBtn!.click();
    });
    await flushUi();

    expect(container.textContent).toContain('2 selected');
    expect(container.textContent).toContain('Deselect All');

    const confirmBtn = Array.from(container.querySelectorAll('.bulk-bar button')).find(
      (b) => b.textContent === 'Confirm',
    );
    expect(confirmBtn).toBeTruthy();

    await act(async () => {
      confirmBtn!.click();
    });
    await flushUi();

    expect(txApi.bulkTransactions).toHaveBeenCalledWith({
      transactionIds: ['tx-1', 'tx-2'],
      action: 'CONFIRM',
    });
  });
});
