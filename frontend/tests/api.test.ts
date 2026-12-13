import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  deleteVoid,
  getJson,
  postJson,
  postVoid,
} from '../src/services/http/client';
import {
  getInboxSummary,
  getInsights,
  getNetWorth,
  loadDashboard,
  loadDashboardOverview,
} from '../src/services/api/dashboard';
import {
  createTransaction,
  deleteTransaction,
  searchTransactions,
  setTransactionSplits,
  updateTransaction,
} from '../src/services/api/transactions';
import { listBills } from '../src/services/api/bills';
import { recordCardPayment } from '../src/services/api/creditCards';
import { deleteGoal, updateGoal } from '../src/services/api/goals';
import { deleteInvestment, updateInvestment } from '../src/services/api/investments';
import { askAssistant, askWidget } from '../src/services/api/chat';
import {
  confirmStatement,
  deleteStatement,
  getStatementDetail,
  listStatements,
  updateStatementMetadata,
  updateStatementRow,
  uploadStatement,
} from '../src/services/api/statements';
import { currentIndianFY, formatINR } from '../src/utils/format';

type MockResponse = {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
};

function respond(body: unknown, status = 200): MockResponse {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    json: async () => body,
  };
}

function mockFetch() {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('HTTP client', () => {
  let fetchMock: ReturnType<typeof mockFetch>;

  beforeEach(() => {
    fetchMock = mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('getJson returns the parsed body', async () => {
    fetchMock.mockResolvedValue(respond({ ok: true }));
    const data = await getJson<{ ok: boolean }>('/api/v1/ping');
    expect(data).toEqual({ ok: true });
  });

  it('getJson throws ApiError for a 400 response', async () => {
    fetchMock.mockResolvedValue(respond('invalid', 400));
    await expect(getJson('/api/v1/ping')).rejects.toBeInstanceOf(ApiError);
  });

  it('surfaces backend JSON error details for 400/422 responses', async () => {
    fetchMock.mockResolvedValue(respond({ error: 'Split sum mismatch: expected 500.00' }, 400));
    await expect(postJson('/api/v1/transactions/search', {})).rejects.toMatchObject({
      status: 400,
      message: 'Split sum mismatch: expected 500.00',
    });
  });

  it('unwraps standardized ApiResponse success envelope and structured error details', async () => {
    fetchMock.mockResolvedValueOnce(
      respond({ success: true, message: 'OK', data: { ok: true }, timestamp: '2026-12-12T10:00:00Z' }),
    );
    const wrapped = await getJson<{ ok: boolean }>('/api/v1/ping');
    expect(wrapped).toEqual({ ok: true });

    fetchMock.mockResolvedValueOnce(
      respond(
        {
          success: false,
          message: 'Validation failed',
          error: { code: 'VALIDATION_ERROR', details: ['amount: must be positive'] },
        },
        400,
      ),
    );
    await expect(postJson('/api/v1/transactions', {})).rejects.toMatchObject({
      status: 400,
      message: 'amount: must be positive',
    });
  });

  it('postJson serializes the payload as JSON', async () => {
    fetchMock.mockResolvedValue(respond({ id: '1' }));
    await postJson('/api/v1/transactions', { amount: 10, type: 'EXPENSE' });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ amount: 10, type: 'EXPENSE' }));
  });

  it('deleteVoid resolves on a 204 response', async () => {
    fetchMock.mockResolvedValue(respond(null, 204));
    await expect(deleteVoid('/api/v1/transactions/1')).resolves.toBeUndefined();
  });

  it('postVoid resolves on a 200 empty response', async () => {
    fetchMock.mockResolvedValue(respond(null, 200));
    await expect(postVoid('/api/v1/transactions/1/approve')).resolves.toBeUndefined();
  });
});

describe('dashboard service', () => {
  let fetchMock: ReturnType<typeof mockFetch>;

  beforeEach(() => {
    fetchMock = mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('maps snake_case breakdown rows to camelCase', async () => {
    fetchMock
      .mockResolvedValueOnce(
        respond({ yearMonth: '2026-10', income: 5000, expense: 2000, savings: 3000, savingsRate: 60 }),
      )
      .mockResolvedValueOnce(respond([{ category_id: 'FOOD', total: 100 }]))
      .mockResolvedValueOnce(respond([]))
      .mockResolvedValueOnce(respond([]));
    const data = await loadDashboard('2026-10');
    expect(data.summary.income).toBe(5000);
    expect(data.summary.savingsRate).toBe(60);
    expect(data.breakdown).toEqual([{ categoryId: 'FOOD', total: 100 }]);
  });
});

describe('transactions service', () => {
  let fetchMock: ReturnType<typeof mockFetch>;

  beforeEach(() => {
    fetchMock = mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('createTransaction posts the payload', async () => {
    fetchMock.mockResolvedValue(respond({ id: 'tx-1', status: 'CONFIRMED' }));
    const tx = await createTransaction({ amount: 10, type: 'EXPENSE' });
    expect(tx.id).toBe('tx-1');
  });

  it('deleteTransaction issues a DELETE to the item endpoint', async () => {
    fetchMock.mockResolvedValue(respond(null, 204));
    await deleteTransaction('tx-1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/transactions/tx-1');
    expect(init.method).toBe('DELETE');
  });
});

describe('chat service', () => {
  let fetchMock: ReturnType<typeof mockFetch>;

  beforeEach(() => {
    fetchMock = mockFetch();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('persists and reuses a browser-local conversation id', async () => {
    fetchMock.mockResolvedValue(
      respond({ success: true, response: 'hi', conversationId: 'server-id-1' }),
    );
    await askWidget('hello');
    expect(window.localStorage.getItem('finance-tracker-conversation-id')).toBe(
      'server-id-1',
    );
    await askWidget('again');
    const secondCall = fetchMock.mock.calls[1];
    const body = JSON.parse(secondCall[1].body as string);
    expect(body.conversationId).toBe('server-id-1');
  });
});

describe('INR formatting and extended platform APIs', () => {
  let fetchMock: ReturnType<typeof mockFetch>;

  beforeEach(() => {
    fetchMock = mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('formats Indian numbers and computes Indian FY boundaries', () => {
    expect(formatINR(123456.5)).toBe('₹1,23,456.50');
    expect(formatINR(null)).toBe('—');
    expect(currentIndianFY(new Date('2026-02-15'))).toBe('FY 2025-26');
    expect(currentIndianFY(new Date('2026-05-15'))).toBe('FY 2026-27');
  });

  it('calls overview, split update, bills list, and grounded assistant endpoint', async () => {
    fetchMock.mockResolvedValue(respond({ ok: true }));
    await loadDashboardOverview({ periodType: 'FY', value: 'FY 2026-27' });
    await updateTransaction('tx-1', { merchant: 'SWIGGY', categoryId: 'W01' });
    await setTransactionSplits('tx-1', [
      { categoryId: 'N01', amount: 150 },
      { categoryId: 'W01', amount: 50 },
    ]);
    await listBills();
    await askAssistant('How much did I spend this month?', 'conv-1');

    const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(calledUrls.some((u) => u.includes('/api/v1/dashboard/overview?periodType=FY'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/transactions/tx-1'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/transactions/tx-1/splits'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/bills'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/assistant/ask'))).toBe(true);
  });

  it('calls net-worth, inbox-summary, insights, ids search, card payment, and CRUD endpoints', async () => {
    fetchMock.mockResolvedValue(respond({ ok: true }));
    await getNetWorth('P01');
    await getInboxSummary();
    await getInsights({ periodType: 'MONTH', personId: 'P01' });
    await searchTransactions({ ids: ['tx-1', 'tx-2'], limit: 50 });
    await recordCardPayment('cc-1', { amount: 2500, sourceAccountId: 'A01' });
    await updateGoal('g-1', { name: 'Emergency', targetAmount: 100000 });
    await updateInvestment('inv-1', {
      name: 'Nifty 50',
      type: 'MUTUAL_FUND',
      contributionAmount: 5000,
      investmentDate: '2026-12-01',
    });
    await askWidget('What is my net worth?', { personId: 'P01', resetScope: true });

    fetchMock.mockResolvedValue(respond(null, 204));
    await deleteGoal('g-1');
    await deleteInvestment('inv-1');

    const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(calledUrls.some((u) => u.includes('/api/v1/net-worth?personId=P01'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/inbox/summary'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('/api/v1/insights?periodType=MONTH'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/transactions/search'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/credit-cards/cc-1/record-payment'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/goals/g-1'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/investments/inv-1'))).toBe(true);
  });

  it('calls staged statement ingestion upload, metadata, row edit, confirm, and delete endpoints', async () => {
    fetchMock.mockResolvedValue(respond({ statement: { id: 'st-1' }, rows: [] }));
    const file = new File(['Date,Narration,Debit,Credit\n01/08/2026,SWIGGY,250,\n'], 'hdfc.csv', { type: 'text/csv' });
    await uploadStatement(file, { bankHint: 'HDFC Bank', kindHint: 'BANK', allowOcr: true });
    await listStatements();
    await getStatementDetail('st-1');
    await updateStatementMetadata('st-1', { detectedBank: 'HDFC Bank', statementCategory: 'BANK' });
    await updateStatementRow('st-1', 'row-1', { merchant: 'SWIGGY', categoryId: 'W01', included: true });
    await confirmStatement('st-1', { targetAccountId: 'A01', updateCardDues: true });

    fetchMock.mockResolvedValue(respond(null, 204));
    await deleteStatement('st-1');

    const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(calledUrls.some((u) => u.endsWith('/api/v1/statements/upload'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/statements'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/statements/st-1'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/statements/st-1/rows/row-1'))).toBe(true);
    expect(calledUrls.some((u) => u.endsWith('/api/v1/statements/st-1/confirm'))).toBe(true);
  });
});
