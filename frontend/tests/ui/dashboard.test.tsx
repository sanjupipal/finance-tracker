// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DashboardPage } from '../../src/features/dashboard/DashboardPage';
import { InsightsPage } from '../../src/features/insights/InsightsPage';
import { buildPaymentRows } from '../../src/features/dashboard/paymentRows';
import { localDateISO } from '../../src/lib/format/localDate';
import type { CreditCard } from '../../src/services/api/creditCards';
import type { SafeToSpendResult } from '../../src/types/domain';
import {
  OVERVIEW,
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  jsonResponse,
  linkHrefs,
  renderWithProviders,
  settle,
  waitFor,
  type BackendOptions,
} from '../security/helpers';

afterEach(cleanup);
beforeEach(() => window.localStorage.clear());

const inDays = (days: number) => {
  const d = new Date();
  return localDateISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
};

const STS = OVERVIEW.safeToSpend as unknown as SafeToSpendResult;

const bill = (id: string, name: string, days: number) => ({
  id,
  name,
  amount: 999,
  variableAmount: false,
  cadence: 'MONTHLY',
  nextDueDate: inDays(days),
  autoPay: false,
  status: 'DUE',
  daysUntilDue: days,
  candidatePaymentTxIds: [],
});

const card = (id: string, name: string, days: number, extra: Partial<CreditCard> = {}) =>
  ({
    id,
    cardName: name,
    status: 'ACTIVE',
    statementBalance: 1234,
    dueDay: Number(inDays(days).slice(8)),
    ...extra,
  }) as CreditCard;

const SPENT = [{ id: 't', txDate: '2026-12-01', amount: 5, type: 'EXPENSE', merchant: 'Cafe', status: 'CONFIRMED' }];

const overview = (over: Record<string, unknown> = {}) => ({ '/api/v1/dashboard/overview': { ...OVERVIEW, ...over } });

const EMPTY = {
  summary: { ...OVERVIEW.summary, income: 0, expense: 0 },
  safeToSpend: { ...STS, mode: 'UNCONFIGURED', safeToSpend: null, liquidCash: null, unpaidBills: 0, unpaidCardDues: 0 },
  accounts: [],
  recent: [],
};

async function render(options: BackendOptions = {}, path = '/') {
  const backend = installBackend(options);
  const mounted = await renderWithProviders(<DashboardPage />, { path });
  await settle(backend);
  return { backend, container: mounted.container };
}

const rowNames = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.pay-rows .pay-name strong')).map((el) => el.textContent);

describe('payment rows', () => {
  const base = { ...STS, windowDays: 15, unpaidCardDues: 1234 };

  it('merges bills and cards by due date, after anything overdue', () => {
    const rows = buildPaymentRows({
      safeToSpend: {
        ...base,
        overdueItems: [{ kind: 'CARD', id: 'late', name: 'Late card', amount: 10, dueDate: inDays(-3) }],
      },
      bills: [bill('b', 'Internet', 6)],
      cards: [card('c', 'Rewards', 4), card('late', 'Late card', -3)],
      memberFiltered: false,
    });
    expect(rows.map((row) => row.name)).toEqual(['Late card', 'Rewards', 'Internet']);
    expect(rows.map((row) => row.overdue)).toEqual([true, false, false]);
  });

  it('leaves out cards that are inactive, outside the window or already billed', () => {
    const rows = buildPaymentRows({
      safeToSpend: base,
      bills: [{ ...bill('b', 'Card bill', 2), accountId: 'A9' }],
      cards: [
        card('1', 'Closed', 2, { status: 'CLOSED' }),
        card('2', 'Later', 20, { billingCycleDay: 1 }),
        card('3', 'Billed', 2, { accountId: 'A9' }),
        card('4', 'Nothing owed', 2, { statementBalance: 0, minDue: 0 }),
      ],
      memberFiltered: false,
    });
    expect(rows.map((row) => row.name)).toEqual(['Card bill', 'Credit card dues']);
  });

  it('keeps a statement with no billing day, however far off its next due day is', () => {
    const rows = buildPaymentRows({
      safeToSpend: base,
      bills: [],
      cards: [card('u', 'Undated', 20)],
      memberFiltered: false,
    });
    expect(rows.map((row) => row.name)).toEqual(['Undated']);
  });

  it.each([
    ['the cards are unavailable', undefined, false],
    ['no card has a due day', [card('c', 'Rewards', 4, { dueDay: null })], false],
    ['a member is selected', [card('c', 'Rewards', 4)], true],
  ])('shows the server total as one row when %s', (_why, cards, memberFiltered) => {
    const rows = buildPaymentRows({ safeToSpend: base, bills: [], cards, memberFiltered });
    expect(rows.map((row) => [row.name, row.amount])).toEqual([['Credit card dues', 1234]]);
  });
});

describe('safe to spend', () => {
  it('shows server figures, overdue items first, and never an "as of" date', async () => {
    const { container } = await render({
      fixtures: {
        ...overview({
          upcomingBills: [bill('b1', 'Internet', 5), bill('b2', 'Power', -2)],
          safeToSpend: {
            ...STS,
            windowDays: 15,
            overdue: true,
            overdueAmount: 5999,
            overdueItems: [
              { kind: 'BILL', id: 'b2', name: 'Power', amount: 999, dueDate: inDays(-2) },
              { kind: 'CARD', id: 'c1', name: 'Rewards', amount: 5000, dueDate: inDays(-4) },
            ],
          },
        }),
        '/api/v1/credit-cards': [card('c1', 'Rewards', -4)],
      },
    });
    expect(rowNames(container)).toEqual(['Bank & wallet balances', 'Rewards', 'Power', 'Internet', 'Safe to spend']);
    expect(hasText(container, 'Overdue: ₹5,999, already counted in this figure')).toBe(true);
    expect(container.querySelector('button[aria-label="Pay Rewards, ₹5,000"]')).not.toBeNull();
    expect(container.querySelector('.sts-figure')?.textContent).toBe('₹25,000');
    expect(hasText(container, 'as of')).toBe(false);
  });

  it('a deficit on partial balances states the shortfall and names the accounts', async () => {
    const { container } = await render({
      fixtures: overview({
        safeToSpend: {
          ...STS,
          safeToSpend: -1500,
          deficit: true,
          partialBalanceCoverage: true,
          untrackedAccounts: ['Salary', 'Savings', 'Wallet'],
        },
      }),
    });
    expect(container.querySelector('.sts-figure .text-negative')?.textContent).toBe('−₹1,500');
    expect(hasText(container, 'Upcoming payments exceed your balances by ₹1,500')).toBe(true);
    expect(hasText(container, 'Partial: no balance for Salary, Savings and 1 more')).toBe(true);
  });

  it('an estimate shows the server explanation and no breakdown figure', async () => {
    const { container } = await render({
      fixtures: overview({
        safeToSpend: { ...STS, mode: 'CASHFLOW_ESTIMATE', liquidCash: null, explanation: 'Server words.' },
        recent: SPENT,
      }),
    });
    expect(hasText(container, 'Server words.')).toBe(true);
    expect(hasText(container, 'Estimate: add account balances for an exact figure')).toBe(true);
    expect(hasText(container, 'Bank & wallet balances')).toBe(false);
    expect(rowNames(container)).toEqual(['Credit card dues']);
  });

  it('unconfigured shows a setup step instead of a figure', async () => {
    const { container } = await render({
      fixtures: overview({
        safeToSpend: { ...STS, mode: 'UNCONFIGURED', safeToSpend: null, liquidCash: null },
        recent: SPENT,
      }),
    });
    expect(container.querySelector('.sts-figure')).toBeNull();
    expect(hasText(container, "Add your bank balances to see what's safe to spend.")).toBe(true);
  });

  it('Mark paid sends nothing until it is confirmed', async () => {
    const { backend, container } = await render({ fixtures: overview({ upcomingBills: [bill('b1', 'Internet', 5)] }) });
    await clickButton(container, 'Mark paid');
    expect(backend.find(/mark-paid/)).toEqual([]);
    expect(hasText(container, "This can't be undone.")).toBe(true);
    await clickButton(container, 'Mark as paid');
    await settle(backend);
    expect(backend.find('/api/v1/bills/b1/mark-paid', 'POST')).toHaveLength(1);
  });
});

describe('widgets', () => {
  it('a failing overview leaves budgets and attention working', async () => {
    const { container } = await render({
      routes: { '/api/v1/dashboard/overview': () => jsonResponse(500, { message: 'boom' }) },
      fixtures: {
        '/api/v1/budgets': [
          { id: '1', categoryId: 'c', categoryName: 'Shopping', budgetAmount: 6000, actualSpent: 7900, percentage: 132 },
          { id: '2', categoryId: 'd', categoryName: 'Dining', budgetAmount: 6000, actualSpent: 600, percentage: 10 },
        ],
      },
    });
    await waitFor(() => hasText(container, "Couldn't load safe to spend."), 'widget error');
    expect(hasText(container, "Couldn't load spending by category.")).toBe(true);
    expect(hasText(container, 'Over by ₹1,900')).toBe(true);
    expect(hasText(container, '1 other budget is on track')).toBe(true);
    expect(hasText(container, 'Over budget')).toBe(true);
    expect(hasText(container, 'Nothing needs your attention')).toBe(false);
  });

  it('an empty account gets the checklist and no figures at all', async () => {
    const { container } = await render({ fixtures: overview(EMPTY) });
    expect(hasText(container, 'Set up your household in 4 steps')).toBe(true);
    expect(hasText(container, '0 of 4 done')).toBe(true);
    expect(container.textContent).not.toContain('₹');
    expect(findButton(container, 'Dismiss checklist')).toBeNull();
  });

  it('after a step the widgets appear below the checklist, which can then be dismissed', async () => {
    window.localStorage.setItem('finance-tracker-setup-u-user', 'active');
    const { container } = await render();
    expect(hasText(container, 'Set up your household in 4 steps')).toBe(true);
    expect(container.querySelector('.sts-figure')).not.toBeNull();
    await clickButton(container, 'Dismiss checklist');
    expect(hasText(container, 'Set up your household in 4 steps')).toBe(false);
  });

  it('a partial period compares no percentage; a complete one does', async () => {
    const partial = await render({
      fixtures: overview({ period: { type: 'MONTH', label: 'This month', startDate: inDays(-1), endDate: inDays(1) } }),
    });
    expect(partial.container.querySelector('.metric-delta')).toBeNull();
    expect(hasText(partial.container, 'total ₹38,000')).toBe(true);
    await cleanup();
    const complete = await render({
      fixtures: overview({ period: { type: 'MONTH', label: 'Nov 2025', startDate: '2025-11-01', endDate: '2025-11-30' } }),
    });
    expect(complete.container.querySelector('.metric-delta')?.textContent).toBe('↑ 5.2% vs Oct');
  });

  it('offers Set balances and drill-down links to a USER, and no admin destination', async () => {
    const { backend, container } = await render({ me: 'USER' });
    await act(async () => undefined);
    expect(linkHrefs(container)).toContain('/insights');
    expect(linkHrefs(container).some((href) => href.startsWith('/transactions?category=cat-food'))).toBe(true);
    expect(backend.adminOnly()).toEqual([]);
  });

  it('Insights compares spending only between complete periods', async () => {
    const spend = async (period: Record<string, unknown>) => {
      const backend = installBackend({ fixtures: overview({ period }) });
      const { container } = await renderWithProviders(<InsightsPage />, { path: '/insights' });
      await settle(backend);
      return container.querySelector('.stat-grid')?.firstElementChild?.textContent ?? '';
    };
    const partial = await spend({ type: 'MONTH', label: '2026-12', startDate: inDays(-1), endDate: inDays(1) });
    expect(partial).toContain('so far');
    expect(partial).toContain('total ₹38,000');
    expect(partial).not.toContain(' vs ');
    await cleanup();
    const complete = await spend({ type: 'MONTH', label: '2025-11', startDate: '2025-11-01', endDate: '2025-11-30' });
    expect(complete).toContain('SpendingNov 2025 · Household');
    expect(complete).toContain('+\u00a0₹2,000');
    expect(complete).toContain('vs Oct');
  });

  it('stacks two independent columns from 1024 px and keeps one ordered column below', async () => {
    const single = await render();
    expect(single.container.querySelector('.dash-col')).toBeNull();
    await cleanup();
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === '(min-width: 1024px)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      const { container } = await render();
      const columns = [...container.querySelectorAll('.dash-col')];
      expect(columns.map((col) => [...col.children].map((card) => card.getAttribute('data-area')))).toEqual([
        ['sts', 'kpis', 'cat'],
        ['att', 'bud', 'net', 'rec'],
      ]);
    } finally {
      window.matchMedia = original;
    }
  });

  it('Insights carries the six-month chart', async () => {
    const backend = installBackend();
    const { container } = await renderWithProviders(<InsightsPage />, { path: '/insights' });
    await settle(backend);
    expect(container.querySelector('.trend-chart')).not.toBeNull();
  });
});
