import { deleteVoid, getJson, postJson } from '../http/client';
import type { BudgetResponse } from '../../types/domain';

export interface CreateBudgetPayload {
  categoryId: string;
  yearMonth: string;
  budgetAmount: number;
}

export interface ZeroBaseResponse {
  totalIncome: number;
  totalAllocated: number;
  unallocated: number;
}

export function getBudgets(yearMonth: string): Promise<BudgetResponse[]> {
  return getJson<BudgetResponse[]>(`/api/v1/budgets?yearMonth=${encodeURIComponent(yearMonth)}`);
}

export function getZeroBaseBudget(yearMonth: string): Promise<ZeroBaseResponse> {
  return getJson<ZeroBaseResponse>(`/api/v1/budgets/zerobase?yearMonth=${encodeURIComponent(yearMonth)}`);
}

export function createOrUpdateBudget(payload: CreateBudgetPayload): Promise<BudgetResponse> {
  return postJson<BudgetResponse>('/api/v1/budgets', payload);
}

export function deleteBudget(id: string): Promise<void> {
  return deleteVoid(`/api/v1/budgets/${encodeURIComponent(id)}`);
}
