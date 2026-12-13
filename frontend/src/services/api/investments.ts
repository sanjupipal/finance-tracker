import { deleteVoid, getJson, postJson, putJson } from '../http/client';
import type { InvestmentView, Person } from '../../types/domain';

export interface CreateInvestmentPayload {
  name: string;
  type: string;
  contributionAmount: number;
  investmentDate: string;
  personId?: string;
  notes?: string;
}

export interface InvestmentsView {
  rows: InvestmentView[];
  persons: Person[];
}

export interface AssetAllocationItem {
  type: string;
  amount: number;
  percentage: number;
}

export function listInvestments(): Promise<InvestmentView[]> {
  return getJson<InvestmentView[]>('/api/v1/investments');
}

export function getAssetAllocation(): Promise<AssetAllocationItem[]> {
  return getJson<AssetAllocationItem[]>('/api/v1/investments/allocation');
}

export function createInvestment(payload: CreateInvestmentPayload): Promise<InvestmentView> {
  return postJson<InvestmentView>('/api/v1/investments', payload);
}

export function updateInvestment(id: string, payload: CreateInvestmentPayload): Promise<InvestmentView> {
  return putJson<InvestmentView>(`/api/v1/investments/${encodeURIComponent(id)}`, payload);
}

export function deleteInvestment(id: string): Promise<void> {
  return deleteVoid(`/api/v1/investments/${encodeURIComponent(id)}`);
}

export function listPersons(): Promise<Person[]> {
  return getJson<Person[]>('/api/v1/settings/persons');
}

export function loadInvestments(): Promise<InvestmentsView> {
  return Promise.all([listInvestments(), listPersons()]).then(([rows, persons]) => ({
    rows,
    persons,
  }));
}
