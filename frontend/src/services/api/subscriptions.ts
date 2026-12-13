import { getJson } from '../http/client';

export interface SubscriptionView {
  merchant: string;
  monthlyAmount: number;
  occurrences: number;
  lastCharged: string;
}

export interface BriefingResponse {
  yearMonth: string;
  summary: {
    income: number;
    expense: number;
    savings: number;
    savingsRate: number;
  };
  breakdown: Array<{ categoryName?: string; name?: string; total: number; percentage?: number }>;
  runway: {
    liquidAssets: number;
    monthlyExpense: number;
    runwayMonths: number;
  };
  subscriptions: SubscriptionView[];
}

export function getSubscriptions(): Promise<SubscriptionView[]> {
  return getJson<SubscriptionView[]>('/api/v1/subscriptions');
}

export function getBriefing(yearMonth = new Date().toISOString().slice(0, 7)): Promise<BriefingResponse> {
  return getJson<BriefingResponse>(`/api/v1/assistant/briefing?yearMonth=${encodeURIComponent(yearMonth)}`);
}
