// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { LedgerPanel } from '../src/features/transactions/LedgerPanel';
import { ReviewPanel } from '../src/features/transactions/ReviewPanel';
import { SourcesPanel } from '../src/features/transactions/SourcesPanel';
import {
  ACCOUNTS,
  CATEGORIES,
  PERSONS,
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  renderWithProviders,
  settle,
  waitFor,
  type Backend,
} from './security/helpers';

afterEach(cleanup);

const TX = {
  id: 'tx-1',
  txDate: '2026-12-10 12:00:00',
  amount: 450,
  type: 'EXPENSE',
  merchant: 'Sample Cafe',
  status: 'NEEDS_REVIEW',
  source: 'ANDROID_SMS',
};

const base = {
  '/api/v1/settings/categories': CATEGORIES,
  '/api/v1/settings/persons': PERSONS,
  '/api/v1/settings/accounts': ACCOUNTS,
};

const sent = (backend: Backend, method: string, path: string) =>
  backend.find(path).filter((r) => r.method === method && r.pathname === path);

async function press(element: Element | null) {
  expect(element).not.toBeNull();
  await act(async () => {
    (element as HTMLElement).click();
  });
}

async function type(element: Element | null, value: string) {
  expect(element).not.toBeNull();
  const proto = Object.getPrototypeOf(element) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
  await act(async () => {
    setter.call(element, value);
    element!.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}

describe('Ledger row actions', () => {
  async function openAction(container: HTMLElement, name: string) {
    await press(container.querySelector('button[aria-label^="Actions for Sample Cafe"]'));
    await clickButton(container, name);
  }

  it('shows the raw message and the attachment in the Inspect drawer, and saves splits', async () => {
    const backend = installBackend({
      me: 'ADMIN',
      fixtures: {
        ...base,
        '/api/v1/transactions': [TX],
        '/api/v1/transactions/tx-1/source': {
          rawMessage: { source: 'ANDROID_SMS', text: 'Rs.450 spent at Sample Cafe', classification: 'TRANSACTION' },
          sourceDocument: { sourceProvider: 'GMAIL', documentType: 'BANK_STATEMENT', processingStatus: 'PROCESSED' },
        },
        '/api/v1/transactions/tx-1/splits': TX,
      },
    });
    const { container } = await renderWithProviders(<LedgerPanel />);
    await waitFor(() => hasText(container, 'Sample Cafe'), 'row');
    await settle(backend);

    await openAction(container, 'Inspect');
    await waitFor(() => hasText(container, 'Rs.450 spent at Sample Cafe'), 'raw message');
    expect(hasText(container, 'Bank statement')).toBe(true);

    await clickButton(container, 'Split Categories');
    await clickButton(container, '+ Add Split');
    await type(container.querySelector('[aria-label="Category for split 1"]'), CATEGORIES[0].id);
    await type(container.querySelector('[aria-label="Amount for split 1"]'), '400');
    expect(findButton(container, 'Save Splits')!.disabled).toBe(true);
    await type(container.querySelector('[aria-label="Amount for split 2"]'), '50');
    // The amounts add up, but the server refuses a split with no category.
    expect(findButton(container, 'Save Splits')!.disabled).toBe(true);
    expect(hasText(container, 'Choose a category and enter an amount for every split.')).toBe(true);
    await type(container.querySelector('[aria-label="Category for split 2"]'), CATEGORIES[0].id);
    await clickButton(container, 'Save Splits');
    await settle(backend);
    expect(sent(backend, 'PUT', '/api/v1/transactions/tx-1/splits')).toHaveLength(1);

    await press(container.querySelector('[aria-label="Remove split 2"]'));
    expect(container.querySelector('[aria-label="Amount for split 2"]')).toBeNull();
  });

  it('deletes only after the dialog that names the row is confirmed', async () => {
    const backend = installBackend({ me: 'ADMIN', fixtures: { ...base, '/api/v1/transactions': [TX] } });
    const { container } = await renderWithProviders(<LedgerPanel />);
    await waitFor(() => hasText(container, 'Sample Cafe'), 'row');
    await settle(backend);

    await openAction(container, 'Delete');
    const dialog = container.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Delete Sample Cafe');
    expect(sent(backend, 'DELETE', '/api/v1/transactions/tx-1')).toHaveLength(0);
    await clickButton(dialog as HTMLElement, 'Delete');
    await settle(backend);
    expect(sent(backend, 'DELETE', '/api/v1/transactions/tx-1')).toHaveLength(1);
  });
});

describe('Review queue', () => {
  it('approves directly, rejects only after confirming, and resolves a duplicate', async () => {
    const backend = installBackend({
      me: 'ADMIN',
      fixtures: {
        ...base,
        '/api/v1/transactions/review': [TX],
        '/api/v1/duplicates': [{ id: 'd1', matchReason: 'Same amount', matchScore: 0.9, primaryTx: TX, candidateTx: TX }],
      },
    });
    const { container } = await renderWithProviders(<ReviewPanel />);
    await waitFor(() => findButton(container, 'Approve'), 'queue');
    await settle(backend);

    await clickButton(container, 'Reject');
    expect(sent(backend, 'POST', '/api/v1/transactions/tx-1/reject')).toHaveLength(0);
    await clickButton(container, 'Reject transaction');
    await settle(backend);
    expect(sent(backend, 'POST', '/api/v1/transactions/tx-1/reject')).toHaveLength(1);

    await clickButton(container, 'Approve');
    await settle(backend);
    expect(sent(backend, 'POST', '/api/v1/transactions/tx-1/approve')).toHaveLength(1);

    await clickButton(container, 'Duplicate Candidates (1)');
    await clickButton(container, 'Merge Sources');
    await settle(backend);
    expect(sent(backend, 'POST', '/api/v1/duplicates/d1/resolve')).toHaveLength(1);
  });
});

describe('Import & sources', () => {
  const statement = {
    id: 'st-1',
    fileName: 'old.pdf',
    status: 'PREVIEW_READY',
    statementCategory: 'BANK',
    currency: 'INR',
    validationStatus: 'PASSED',
    validation: null,
  };
  const fixtures = {
    ...base,
    '/api/v1/import/batches': [],
    '/api/v1/import/paste': { total: 1, confirmed: 1, review: 0, ignored: 0, duplicates: 0, failed: 0 },
    '/api/v1/import/resync': { total: 1, confirmed: 1, review: 0, ignored: 0, duplicates: 0, failed: 0 },
    '/api/v1/mailbox/status': { connected: true, status: 'CONNECTED', provider: 'GMAIL', id: 'm1', providerAccountId: 'a@example.test' },
    '/api/v1/mailbox/sync': { status: 'COMPLETED', messagesDiscovered: 0, statementsProcessed: 0 },
    '/api/v1/statements': [statement],
    '/api/v1/statements/st-1': { statement, rows: [] },
  };

  async function render() {
    const backend = installBackend({ me: 'ADMIN', fixtures });
    const { container } = await renderWithProviders(<SourcesPanel onOpenReview={() => undefined} />);
    await waitFor(() => findButton(container, 'Sync Now'), 'mailbox');
    await settle(backend);
    return { backend, container };
  }

  it('pastes SMS, reprocesses raw messages, and syncs, disconnects and purges Gmail', async () => {
    const { backend, container } = await render();

    await type(container.querySelector('textarea'), 'Rs.450 spent');
    await clickButton(container, 'Import Pasted Messages');
    await settle(backend);
    expect(sent(backend, 'POST', '/api/v1/import/paste')).toHaveLength(1);

    await clickButton(container, 'Reprocess Raw Messages');
    await settle(backend);
    expect(sent(backend, 'POST', '/api/v1/import/resync')).toHaveLength(1);

    await clickButton(container, 'Sync Now');
    await settle(backend);
    expect(sent(backend, 'POST', '/api/v1/mailbox/sync')).toHaveLength(1);

    const menu = () => press(container.querySelector('[aria-label="More actions for a@example.test"]'));
    for (const [item, confirm] of [['Disconnect', 'Disconnect'], ['Purge synced data', 'Disconnect & Purge']]) {
      await menu();
      await clickButton(container, item);
      await clickButton(container.querySelector<HTMLElement>('[role="dialog"]')!, confirm);
      await settle(backend);
    }
    expect(sent(backend, 'POST', '/api/v1/mailbox/disconnect').map((r) => JSON.parse(r.body!).purgeData)).toEqual([
      false,
      true,
    ]);
    expect(container.querySelector('a[href="/settings?section=integrations"]')).not.toBeNull();
  });

  it('resumes an earlier preview, closes it with Escape, and discards only after confirming', async () => {
    const { backend, container } = await render();

    await press(container.querySelector('[aria-label="Resume old.pdf"]'));
    await waitFor(() => hasText(container, 'Review statement'), 'preview');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    await clickButton(container, 'Resume preview');
    await clickButton(container, 'Discard Preview');
    expect(sent(backend, 'DELETE', '/api/v1/statements/st-1')).toHaveLength(0);
    await clickButton(container, 'Discard');
    await settle(backend);
    expect(sent(backend, 'DELETE', '/api/v1/statements/st-1')).toHaveLength(1);
    expect(hasText(container, 'Review statement')).toBe(false);
  });
});
