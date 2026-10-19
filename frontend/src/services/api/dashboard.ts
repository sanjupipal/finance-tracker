import { getJson } from '../http/client';
import type {
  CategorySpend,
  DashboardSummary,
  GoalSummary,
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
  const breakdown = getJson<Array<{ category_id: string; total: number }>>(
    withMonth('/api/v1/dashboard/breakdown', yearMonth),
  ).then((rows) =>
    rows.map((row) => ({ categoryId: row.category_id, total: Number(row.total) || 0 })),
  );
  const goals = getJson<GoalSummary[]>('/api/v1/dashboard/goals');
  const recent = getJson<TransactionResponse[]>('/api/v1/dashboard/recent?limit=10');
  return Promise.all([summary, breakdown, goals, recent]).then(
    ([s, b, g, r]) => ({ summary: s, breakdown: b, goals: g, recent: r }),
  );
}
