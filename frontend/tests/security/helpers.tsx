// @vitest-environment jsdom
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from '../../src/context/AuthContext';
import { AssistantProvider } from '../../src/context/AssistantContext';
import { UserPreferencesProvider } from '../../src/context/UserPreferencesContext';
import { AppRouter } from '../../src/app/router';
import { isAdminOnly } from './backendAccess';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// ── Responses ────────────────────────────────────────────────────────────────

export function jsonResponse(status: number, body: unknown, url = '/api/v1/x'): Response {
  const response = new Response(body === undefined || status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
  Object.defineProperty(response, 'url', { value: `http://localhost${url}` });
  return response;
}

export function envelope(data: unknown): { success: true; data: unknown } {
  return { success: true, data };
}

// ── Fixtures ─────────────────────────────────────────────────────────────────

export const USER_ME = { id: 'u-user', name: 'Uma User', email: 'uma@example.test', role: 'USER' };
export const ADMIN_ME = { id: 'u-admin', name: 'Adam Admin', email: 'adam@example.test', role: 'ADMIN' };

export function meFor(role: string): { id: string; name: string; email: string; role: string } {
  if (role === 'ADMIN') return ADMIN_ME;
  if (role === 'USER') return USER_ME;
  return { id: `u-${role.toLowerCase()}`, name: 'Other', email: 'other@example.test', role };
}

const SUMMARY = { yearMonth: '2026-12', income: 100000, expense: 40000, savings: 60000, savingsRate: 60 };

export const OVERVIEW = {
  period: { type: 'MONTH', label: 'December 2026', startDate: '2026-12-01', endDate: '2026-12-31' },
  summary: SUMMARY,
  previousSummary: { ...SUMMARY, expense: 38000 },
  expenseDelta: 2000,
  expenseDeltaPct: 5.2,
  breakdown: [{ category_id: 'cat-food', category_name: 'Food', total: 12000 }],
  trend: [{ yearMonth: '2026-12', income: 100000, expense: 40000, savings: 60000 }],
  safeToSpend: {
    mode: 'BALANCE_BACKED',
    safeToSpend: 25000,
    liquidCash: 50000,
    unpaidBills: 5000,
    unpaidCardDues: 2000,
    budgetHeadroom: 3000,
    deficit: false,
    partialBalanceCoverage: false,
    untrackedAccounts: [],
    windowDays: 30,
    explanation: 'Based on verified balances.',
  },
  accounts: [],
  upcomingBills: [],
  recurring: [],
  budgets: [],
  insights: [],
  goals: [],
  recent: [],
};

export const NET_WORTH = {
  liquidAssets: 50000,
  investedPrincipal: 20000,
  totalAssets: 70000,
  cardLiabilities: 1000,
  loanLiabilities: 0,
  totalLiabilities: 1000,
  netWorth: 69000,
  trackedAccountsCount: 1,
  untrackedAccountNames: [],
  valuationNote: 'Valuation note fixture',
};

export const PERSONS = [{ id: 'P01', name: 'Alex', monthlyIncome: 50000 }];
export const ACCOUNTS = [
  {
    id: 'A01',
    name: 'HDFC Savings',
    institution: 'HDFC Bank',
    accountType: 'SAVINGS',
    personId: 'P01',
    currentBalance: 50000,
    includeInSafeToSpend: true,
  },
];
export const CATEGORIES = [{ id: 'cat-food', name: 'Food' }];

export const USER_PREFERENCES = {
  language: 'en-IN',
  country: 'IN',
  state: null,
  timezone: 'Asia/Kolkata',
  timeFormat: '12H',
  firstDayOfWeek: 'MONDAY',
  financialYearStartMonth: 4,
  monthlyReportingStartDay: 1,
  defaultTxDateRange: '30D',
  defaultDashboardPeriod: 'MONTH',
  sidebarCollapsed: false,
  defaultLandingPage: '/',
  chartStyle: 'BAR',
  tableDensity: 'COMFORTABLE',
  theme: 'system',
  layoutDensity: 'comfortable',
  reducedMotion: false,
  highContrast: false,
  defaultCurrency: 'INR',
  currencyDisplayStyle: 'SYMBOL',
  decimalPrecision: 2,
  indianNumberGrouping: true,
  dateFormat: 'DD/MM/YYYY',
};

export const INBOX_QUIET = { needsReviewCount: 0, pendingDuplicatesCount: 0, totalActionable: 0, mailboxAttentionCount: 0 };

/** Path -> body for endpoints whose pages crash on a bare `[]`. Anything else answers `[]`. */
export const DEFAULT_FIXTURES: Record<string, unknown> = {
  '/api/v1/dashboard/overview': OVERVIEW,
  '/api/v1/dashboard/runway': { liquidAssets: 50000, monthlyExpense: 40000, runwayMonths: 1.25 },
  '/api/v1/dashboard/forecast': {
    yearMonth: '2026-12',
    currentExpense: 20000,
    projectedExpense: 40000,
    projectedSavings: 60000,
    daysElapsed: 15,
    totalDays: 31,
  },
  '/api/v1/inbox/summary': INBOX_QUIET,
  '/api/v1/net-worth': NET_WORTH,
  '/api/v1/settings/persons': PERSONS,
  '/api/v1/settings/accounts': ACCOUNTS,
  '/api/v1/settings/categories': CATEGORIES,
  '/api/v1/budgets/zerobase': {
    totalIncome: 100000,
    totalAllocated: 40000,
    unallocated: 60000,
  },
  '/api/v1/me/preferences': USER_PREFERENCES,
  // `/settings` opens on Profile, so the shared fixtures need one.
  '/api/v1/me/profile': {
    id: 'u-me',
    name: 'Fixture Person',
    email: 'person@example.test',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-01-05T08:30:00Z',
    lastLoginAt: null,
  },
};

// ── Fetch recorder / fake backend ────────────────────────────────────────────

export interface RecordedRequest {
  readonly method: string;
  readonly pathname: string;
  readonly search: string;
  readonly body: string | null;
}

/** What `/api/v1/auth/me` answers: a role (200), `null` (401), or `'PENDING'` (never resolves). */
export type MeResult = string | null | 'PENDING';

export interface RouteContext {
  readonly request: RecordedRequest;
}
export type RouteHandler = (ctx: RouteContext) => Response | Promise<Response> | unknown;

export interface BackendOptions {
  /** One result, or a sequence consumed per `/me` call (the last entry repeats). */
  me?: MeResult | readonly MeResult[];
  /** Role returned by POST /api/v1/auth/login, or null for a 401. */
  login?: string | null;
  /** Extra fixtures keyed by pathname. Override entries in DEFAULT_FIXTURES. */
  fixtures?: Record<string, unknown>;
  /** Handlers keyed by `METHOD /path` or `/path`; may return a Response or a plain body. */
  routes?: Record<string, RouteHandler>;
}

export interface Backend {
  readonly requests: RecordedRequest[];
  readonly fetchMock: ReturnType<typeof vi.fn>;
  /** Replace the `/me` sequence and restart it from the first entry. */
  setMe: (me: MeResult | readonly MeResult[]) => void;
  setRoute: (key: string, handler: RouteHandler | undefined) => void;
  meCalls: () => number;
  inflight: () => number;
  /** Requests whose pathname matches (optionally for one method). */
  find: (pathname: string | RegExp, method?: string) => RecordedRequest[];
  adminOnly: () => RecordedRequest[];
  /** Requests recorded after `mark` (use `backend.requests.length` as the mark). */
  since: (mark: number) => RecordedRequest[];
}

function toArray<T>(value: T | readonly T[]): readonly T[] {
  return Array.isArray(value) ? (value as readonly T[]) : [value as T];
}

export function installBackend(options: BackendOptions = {}): Backend {
  const requests: RecordedRequest[] = [];
  const routes = new Map<string, RouteHandler>(Object.entries(options.routes ?? {}));
  const fixtures = { ...DEFAULT_FIXTURES, ...(options.fixtures ?? {}) };
  let meSequence = toArray<MeResult>(options.me === undefined ? 'USER' : options.me);
  let meIndex = 0;
  let meCount = 0;
  let inflight = 0;
  let neverResolving = 0;

  const respond = (path: string, value: unknown): Response =>
    value instanceof Response ? value : jsonResponse(200, envelope(value), path);

  const handle = async (request: RecordedRequest): Promise<Response> => {
    const { method, pathname } = request;
    const custom = routes.get(`${method} ${pathname}`) ?? routes.get(pathname);
    if (custom) return respond(pathname, await custom({ request }));

    if (pathname === '/api/v1/auth/me') {
      meCount += 1;
      const result = meSequence[Math.min(meIndex, meSequence.length - 1)];
      meIndex += 1;
      if (result === 'PENDING') {
        neverResolving += 1; // deliberately hangs; must not keep `settle` waiting
        return new Promise<Response>(() => undefined);
      }
      if (result === null) return jsonResponse(401, { message: 'no session' }, pathname);
      return jsonResponse(200, envelope(meFor(result)), pathname);
    }
    if (pathname === '/api/v1/auth/login' && method === 'POST') {
      if (options.login === null || options.login === undefined) return jsonResponse(401, { message: 'bad' }, pathname);
      return jsonResponse(200, envelope(meFor(options.login)), pathname);
    }
    if (pathname === '/api/v1/auth/logout') return jsonResponse(200, envelope(null), pathname);
    if (Object.hasOwn(fixtures, pathname)) return respond(pathname, fixtures[pathname]);
    return respond(pathname, []);
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, 'http://localhost');
    const request: RecordedRequest = {
      method: (init?.method ?? 'GET').toUpperCase(),
      pathname: url.pathname,
      search: url.search,
      body: typeof init?.body === 'string' ? init.body : null,
    };
    requests.push(request);
    inflight += 1;
    try {
      return await handle(request);
    } finally {
      inflight -= 1;
    }
  });
  vi.stubGlobal('fetch', fetchMock);

  const matches = (request: RecordedRequest, pathname: string | RegExp, method?: string) =>
    (method === undefined || request.method === method.toUpperCase()) &&
    (typeof pathname === 'string' ? request.pathname === pathname : pathname.test(request.pathname));

  return {
    requests,
    fetchMock,
    setMe: (me) => {
      meSequence = toArray<MeResult>(me);
      meIndex = 0;
    },
    setRoute: (key, handler) => {
      if (handler) routes.set(key, handler);
      else routes.delete(key);
    },
    meCalls: () => meCount,
    inflight: () => inflight - neverResolving,
    find: (pathname, method) => requests.filter((request) => matches(request, pathname, method)),
    adminOnly: () => requests.filter((request) => isAdminOnly(request.method, request.pathname)),
    since: (mark) => requests.slice(mark),
  };
}

// ── Rendering ────────────────────────────────────────────────────────────────

export interface LocationSnapshot {
  pathname: string;
  search: string;
  state: unknown;
}

export interface Mounted {
  container: HTMLElement;
  client: QueryClient;
  location: () => LocationSnapshot;
  unmount: () => Promise<void>;
}

const mountedList: Mounted[] = [];

export async function cleanup(): Promise<void> {
  while (mountedList.length) {
    const mounted = mountedList.pop();
    await mounted?.unmount();
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}

/** Provider stack used by `App` (Query > Router > Auth > UserPreferences > Assistant). */
export async function renderWithProviders(
  ui: ReactElement,
  options: { path?: string; client?: QueryClient } = {},
): Promise<Mounted> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const client = options.client ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let snapshot: LocationSnapshot = { pathname: '', search: '', state: null };

  function LocationProbe() {
    const location = useLocation();
    snapshot = { pathname: location.pathname, search: location.search, state: location.state };
    return null;
  }

  const mounted: Mounted = {
    container,
    client,
    location: () => snapshot,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
  mountedList.push(mounted);

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[options.path ?? '/']}>
          <AuthProvider>
            <UserPreferencesProvider>
              <AssistantProvider>
                <LocationProbe />
                {ui}
              </AssistantProvider>
            </UserPreferencesProvider>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  return mounted;
}

export function renderApp(path = '/', options: { client?: QueryClient } = {}): Promise<Mounted> {
  return renderWithProviders(<AppRouter />, { path, ...options });
}

// ── DOM helpers ──────────────────────────────────────────────────────────────

export async function sleep(ms = 10): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

/** Polls until `read` returns something truthy, flushing React between attempts. */
export async function waitFor<T>(read: () => T | null | undefined | false, what = 'condition', timeoutMs = 3000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timed out waiting for: ${what}`);
    await sleep(10);
  }
}

/** Waits until no request is in flight and none has been issued for `quietMs`. */
export async function settle(backend: Backend, quietMs = 80): Promise<void> {
  let lastCount = -1;
  let quietSince = Date.now();
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    await sleep(10);
    if (backend.requests.length !== lastCount || backend.inflight() > 0) {
      lastCount = backend.requests.length;
      quietSince = Date.now();
    } else if (Date.now() - quietSince >= quietMs) {
      return;
    }
  }
  throw new Error('requests never settled');
}

export function textOf(container: HTMLElement, text: string): HTMLElement | null {
  return (
    Array.from(container.querySelectorAll<HTMLElement>('*')).find(
      (el) => el.childElementCount === 0 && el.textContent?.trim() === text,
    ) ?? null
  );
}

export function hasText(container: HTMLElement, text: string): boolean {
  return (container.textContent ?? '').includes(text);
}

export function findButton(container: HTMLElement, name: string | RegExp): HTMLButtonElement | null {
  return (
    Array.from(container.querySelectorAll('button')).find((button) => {
      const label = button.textContent?.trim() ?? '';
      return typeof name === 'string' ? label === name : name.test(label);
    }) ?? null
  );
}

export function buttonLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('button')).map((button) => button.textContent?.trim() ?? '');
}

export async function clickButton(container: HTMLElement, name: string | RegExp): Promise<void> {
  const button = findButton(container, name);
  if (!button) throw new Error(`no button ${String(name)}; have: ${buttonLabels(container).join(' | ')}`);
  await act(async () => {
    button.click();
  });
}

export function linkHrefs(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('a')).map((anchor) => anchor.getAttribute('href') ?? '');
}

export function field(container: HTMLElement, label: string): HTMLInputElement {
  const match = Array.from(container.querySelectorAll('label')).find((el) => el.textContent?.trim() === label);
  const input = match?.parentElement?.querySelector('input');
  if (!input) throw new Error(`no input for ${label}`);
  return input as HTMLInputElement;
}

/** The text of a read-only value shown in a description list, without any hint below it. */
export function readOnlyValue(container: HTMLElement, label: string): string {
  const term = Array.from(container.querySelectorAll('dt')).find((el) => el.textContent?.trim() === label);
  const value = term?.nextElementSibling;
  if (!value) throw new Error(`no read-only value for ${label}`);
  return value.firstChild?.textContent ?? '';
}

export async function typeInto(input: HTMLInputElement, value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!setter) throw new Error('no value setter');
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Text shown by the 403 page. */
export const FORBIDDEN_TEXT = 'Access denied (403)';

// ── Shell ────────────────────────────────────────────────────────────────────

/** Makes `matchMedia` answer width queries for a viewport of `width` px. Call before rendering. */
export function stubViewport(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = Boolean(min || max) && (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  });
}

async function openDisclosure(trigger: HTMLButtonElement | null): Promise<void> {
  if (trigger && trigger.getAttribute('aria-expanded') !== 'true') {
    await act(async () => {
      trigger.click();
    });
  }
}

export const accountButton = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('button[aria-label^="Account menu"]');
export const moreButton = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('.more-disclosure > button');

/** Opens the profile menu, where "Sign out" lives. */
export async function openAccountMenu(container: HTMLElement): Promise<void> {
  if (!accountButton(container)) throw new Error('no account menu button');
  await openDisclosure(accountButton(container));
}

/** Opens More. Does nothing when the role has no More button at all. */
export async function openMore(container: HTMLElement): Promise<void> {
  await openDisclosure(moreButton(container));
}

function linkLabels(container: HTMLElement, selector: string): string[] {
  return Array.from(container.querySelectorAll(selector)).map((anchor) => {
    const copy = anchor.cloneNode(true) as HTMLElement;
    copy.querySelector('.nav-badge')?.remove();
    return copy.textContent?.trim() ?? '';
  });
}

/** The links of the primary bar, at every width. */
export const primaryLabels = (container: HTMLElement) => linkLabels(container, 'nav[aria-label="Primary"] .nav-slot > a');

export async function moreLabels(container: HTMLElement): Promise<string[]> {
  await openMore(container);
  return linkLabels(container, '.more-disclosure a');
}

export async function accountLabels(container: HTMLElement): Promise<string[]> {
  await openAccountMenu(container);
  return linkLabels(container, '.profile-disclosure a');
}

/** What sits outside the primary bar and depends on the role: the assistant and the settings links. */
export async function utilityLabels(container: HTMLElement): Promise<string[]> {
  const assistant = (await moreLabels(container)).filter((label) => label === 'Assistant');
  return [...assistant, ...(accountButton(container) ? await accountLabels(container) : [])];
}

export async function waitForUtility(container: HTMLElement, label: string, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(accountButton(container) && (await utilityLabels(container)).includes(label))) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for: ${label}`);
    await sleep(10);
  }
}

/** Alerts that say something: the toast region's assertive live region is in the DOM, empty, all the time. */
export function alerts(container: HTMLElement): Element[] {
  return Array.from(container.querySelectorAll('[role="alert"]')).filter(
    (element) => !(element.parentElement?.classList.contains('toast-region') && !element.textContent),
  );
}
