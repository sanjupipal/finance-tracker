import { deleteVoid, getJson, postJson } from '../http/client';
import type { BillView, RecurringPattern } from '../../types/domain';

export function listBills(): Promise<BillView[]> {
  return getJson<BillView[]>('/api/v1/bills');
}

export function upcomingBills(days = 15): Promise<BillView[]> {
  return getJson<BillView[]>(`/api/v1/bills/upcoming?days=${days}`);
}

export function createBill(payload: {
  name: string;
  merchantPattern?: string;
  amount: number;
  cadence?: string;
  nextDueDate: string;
  categoryId?: string;
  accountId?: string;
  autoPay?: boolean;
}): Promise<BillView> {
  return postJson<BillView>('/api/v1/bills', payload);
}

export function markBillPaid(id: string, transactionId?: string): Promise<BillView> {
  const qs = transactionId ? `?transactionId=${encodeURIComponent(transactionId)}` : '';
  return postJson<BillView>(`/api/v1/bills/${encodeURIComponent(id)}/mark-paid${qs}`, {});
}

export function skipBill(id: string): Promise<BillView> {
  return postJson<BillView>(`/api/v1/bills/${encodeURIComponent(id)}/skip`, {});
}

export function deleteBill(id: string): Promise<void> {
  return deleteVoid(`/api/v1/bills/${encodeURIComponent(id)}`);
}

export function listRecurringPatterns(): Promise<RecurringPattern[]> {
  return getJson<RecurringPattern[]>('/api/v1/bills/recurring');
}
