import { deleteVoid, getJson, postJson, postNoBodyJson, putJson } from '../http/client';
import type { GoalSummary } from '../../types/domain';

export interface CreateGoalPayload {
  name: string;
  targetAmount: number;
  monthlyContribution?: number;
  targetDate?: string;
}

export function listGoals(): Promise<GoalSummary[]> {
  return getJson<GoalSummary[]>('/api/v1/goals');
}

export function createGoal(payload: CreateGoalPayload): Promise<GoalSummary> {
  return postJson<GoalSummary>('/api/v1/goals', payload);
}

export function updateGoal(id: string, payload: CreateGoalPayload): Promise<GoalSummary> {
  return putJson<GoalSummary>(`/api/v1/goals/${encodeURIComponent(id)}`, payload);
}

export function deleteGoal(id: string): Promise<void> {
  return deleteVoid(`/api/v1/goals/${encodeURIComponent(id)}`);
}

export function contributeGoal(id: string, amount: number): Promise<GoalSummary> {
  return postNoBodyJson<GoalSummary>(
    `/api/v1/goals/${encodeURIComponent(id)}/contribute?amount=${encodeURIComponent(String(amount))}`,
  );
}
