import { getJson, patchJson } from '../http/client';
import type {
  AccountOverview,
  CategorySpend,
  DashboardOverview,
  DashboardSummary,
  FinancialInsight,
  GoalSummary,
  InboxSummary,
  NetWorthSummary,
  SafeToSpendResult,
  TransactionResponse,
} from '../../types/domain';

export interface DashboardData {
  summary: DashboardSummary;
  breakdown: CategorySpend[];
  goals: GoalSummary[];
  recent: TransactionResponse[];
}

export interface RunwayData {
  liquidAssets: number;
  monthlyExpense: number;
  runwayMonths: number;
}

export interface ForecastData {
  yearMonth: string;
  currentExpense: number;
  projectedExpense: number;
  projectedSavings: number;
  daysElapsed: number;
  totalDays: number;
}

export function currentYearMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function withMonth(path: string, yearMonth: string): string {
  return `${path}?yearMonth=${encodeURIComponent(yearMonth)}`;
}

export function getRunway(yearMonth: string): Promise<RunwayData> {
  return getJson<RunwayData>(withMonth('/api/v1/dashboard/runway', yearMonth));
}

export function getForecast(yearMonth: string): Promise<ForecastData> {
  return getJson<ForecastData>(withMonth('/api/v1/dashboard/forecast', yearMonth));
}

export function loadDashboard(yearMonth = currentYearMonth()): Promise<DashboardData> {
  const summary = getJson<DashboardSummary>(withMonth('/api/v1/dashboard/summary', yearMonth));
  const breakdown = getJson<Array<{ category_id: string; category_name?: string; total: number }>>(
    withMonth('/api/v1/dashboard/breakdown', yearMonth),
  ).then((rows) =>
    rows.map((row) => ({
      categoryId: row.category_id,
      ...(row.category_name ? { categoryName: row.category_name } : {}),
      total: Number(row.total) || 0,
    })),
  );
  const goals = getJson<GoalSummary[]>('/api/v1/dashboard/goals');
  const recent = getJson<TransactionResponse[]>('/api/v1/dashboard/recent?limit=10');
  return Promise.all([summary, breakdown, goals, recent]).then(
    ([s, b, g, r]) => ({ summary: s, breakdown: b, goals: g, recent: r }),
  );
}

export interface OverviewParams {
  periodType?: string;
  value?: string;
  fromDate?: string;
  toDate?: string;
  personId?: string;
}

/** Query keys shared by every screen that reads these endpoints. */
export const dashboardKeys = {
  overview: (p: OverviewParams) =>
    ['dashboard', 'overview', p.periodType ?? '', p.value ?? '', p.fromDate ?? '', p.toDate ?? '', p.personId ?? 'ALL'] as const,
  inbox: ['inbox-summary'] as const,
  /** Same shape as the Budget page, which shares the cache entry. */
  budgets: (yearMonth: string) => ['budgets', yearMonth] as const,
  creditCards: ['credit-cards'] as const,
};

export function loadDashboardOverview(params: OverviewParams): Promise<DashboardOverview> {
  const qs = new URLSearchParams();
  if (params.periodType) qs.set('periodType', params.periodType);
  if (params.value) qs.set('value', params.value);
  if (params.fromDate) qs.set('fromDate', params.fromDate);
  if (params.toDate) qs.set('toDate', params.toDate);
  if (params.personId) qs.set('personId', params.personId);
  return getJson<DashboardOverview>(`/api/v1/dashboard/overview?${qs.toString()}`);
}

export function updateAccountBalance(
  accountId: string,
  payload: { currentBalance?: number; creditLimit?: number; includeInSafeToSpend?: boolean },
): Promise<AccountOverview> {
  return patchJson<AccountOverview>(
    `/api/v1/accounts/${encodeURIComponent(accountId)}/balance`,
    payload,
  );
}

export function getNetWorth(personId?: string): Promise<NetWorthSummary> {
  const qs = personId && personId !== 'ALL' ? `?personId=${encodeURIComponent(personId)}` : '';
  return getJson<NetWorthSummary>(`/api/v1/net-worth${qs}`);
}

export function getSafeToSpend(): Promise<SafeToSpendResult> {
  return getJson<SafeToSpendResult>('/api/v1/dashboard/safe-to-spend');
}

export function getInboxSummary(): Promise<InboxSummary> {
  return getJson<InboxSummary>('/api/v1/inbox/summary');
}

export function getInsights(params: {
  periodType?: string;
  value?: string;
  fromDate?: string;
  toDate?: string;
  personId?: string;
}): Promise<FinancialInsight[]> {
  const qs = new URLSearchParams();
  if (params.periodType) qs.set('periodType', params.periodType);
  if (params.value) qs.set('value', params.value);
  if (params.fromDate) qs.set('fromDate', params.fromDate);
  if (params.toDate) qs.set('toDate', params.toDate);
  if (params.personId && params.personId !== 'ALL') qs.set('personId', params.personId);
  return getJson<FinancialInsight[]>(`/api/v1/insights?${qs.toString()}`);
}
