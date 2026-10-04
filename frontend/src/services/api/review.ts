import { getJson, postVoid } from '../http/client';
import type { Category, TransactionResponse } from '../../types/domain';

export interface ReviewView {
  rows: TransactionResponse[];
  categories: Category[];
}

export function getReviewQueue(): Promise<TransactionResponse[]> {
  return getJson<TransactionResponse[]>('/api/v1/transactions/review');
}

export function listCategories(): Promise<Category[]> {
  return getJson<Category[]>('/api/v1/settings/categories');
}

export function loadReview(): Promise<ReviewView> {
  return Promise.all([getReviewQueue(), listCategories()]).then(([rows, categories]) => ({
    rows,
    categories,
  }));
}

export function approveTransaction(id: string): Promise<void> {
  return postVoid(`/api/v1/transactions/${encodeURIComponent(id)}/approve`);
}

export function rejectTransaction(id: string): Promise<void> {
  return postVoid(`/api/v1/transactions/${encodeURIComponent(id)}/reject`);
}

export function recategorizeTransaction(id: string, categoryId: string): Promise<void> {
  return postVoid(
    `/api/v1/transactions/${encodeURIComponent(id)}/recategorize?categoryId=${encodeURIComponent(categoryId)}`,
  );
}
