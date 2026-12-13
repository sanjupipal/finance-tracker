import { deleteVoid, getJson, patchJson, postJson, putJson } from '../http/client';
import type {
  Account,
  Category,
  Person,
  TransactionResponse,
} from '../../types/domain';

export interface CreateTransactionPayload {
  amount: number;
  type: string;
  merchant?: string;
  categoryId?: string;
  personId?: string;
  accountId?: string;
  notes?: string;
  txDate?: string;
}

export interface UpdateTransactionPayload {
  txDate?: string;
  amount?: number;
  type?: string;
  subtype?: string;
  merchant?: string;
  categoryId?: string;
  personId?: string;
  accountId?: string;
  linkedTransactionId?: string;
  notes?: string;
  status?: string;
  saveRule?: boolean;
  tags?: string[];
}

export interface SearchTransactionsPayload {
  merchant?: string;
  categoryId?: string;
  personId?: string;
  accountId?: string;
  status?: string;
  type?: string;
  tag?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
  ids?: string[];
}

export interface TransactionsView {
  transactions: TransactionResponse[];
  categories: Category[];
  persons: Person[];
  accounts: Account[];
}

export function listTransactions(limit = 200): Promise<TransactionResponse[]> {
  return getJson<TransactionResponse[]>(`/api/v1/transactions?limit=${limit}`);
}

export function searchTransactions(payload: SearchTransactionsPayload): Promise<TransactionResponse[]> {
  return postJson<TransactionResponse[]>('/api/v1/transactions/search', payload);
}

export function createTransaction(
  payload: CreateTransactionPayload,
): Promise<TransactionResponse> {
  return postJson<TransactionResponse>('/api/v1/transactions', payload);
}

export function updateTransaction(
  id: string,
  payload: UpdateTransactionPayload,
): Promise<TransactionResponse> {
  return patchJson<TransactionResponse>(
    `/api/v1/transactions/${encodeURIComponent(id)}`,
    payload,
  );
}

export function setTransactionSplits(
  id: string,
  splits: Array<{ categoryId: string; amount: number; notes?: string }>,
): Promise<TransactionResponse> {
  return putJson<TransactionResponse>(
    `/api/v1/transactions/${encodeURIComponent(id)}/splits`,
    splits,
  );
}

export function bulkTransactions(payload: {
  transactionIds: string[];
  action: 'CATEGORIZE' | 'CONFIRM' | 'DELETE' | 'SET_TYPE';
  categoryId?: string;
  type?: string;
}): Promise<{ updated: number; action: string }> {
  return postJson('/api/v1/transactions/bulk', payload);
}

export function getTransactionSource(id: string): Promise<Record<string, unknown>> {
  return getJson(`/api/v1/transactions/${encodeURIComponent(id)}/source`);
}

export function deleteTransaction(id: string): Promise<void> {
  return deleteVoid(`/api/v1/transactions/${encodeURIComponent(id)}`);
}

export function listCategories(): Promise<Category[]> {
  return getJson<Category[]>('/api/v1/settings/categories');
}

export function listPersons(): Promise<Person[]> {
  return getJson<Person[]>('/api/v1/settings/persons');
}

export function listAccounts(): Promise<Account[]> {
  return getJson<Account[]>('/api/v1/settings/accounts');
}

export function loadTransactionsView(): Promise<TransactionsView> {
  return Promise.all([
    listTransactions(),
    listCategories(),
    listPersons(),
    listAccounts(),
  ]).then(([transactions, categories, persons, accounts]) => ({
    transactions,
    categories,
    persons,
    accounts,
  }));
}
