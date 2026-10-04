import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  deleteVoid,
  getJson,
  postJson,
  postVoid,
} from '../src/services/http/client';
import { loadDashboard } from '../src/services/api/dashboard';
import {
  createTransaction,
  deleteTransaction,
} from '../src/services/api/transactions';
import { askWidget } from '../src/services/api/chat';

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
