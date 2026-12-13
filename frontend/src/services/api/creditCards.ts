import { getJson, postJson, putJson, deleteVoid } from '../http/client';

export interface CreditCard {
  id: string;
  cardName: string;
  bankName: string;
  holderName: string;
  cardNetwork: string;
  last4: string;
  expiryDate?: string;
  annualFee: number;
  billingCycleDay?: number;
  status: string;
  rewardRules?: string;
  accountId?: string | null;
  statementBalance?: number | null;
  minDue?: number | null;
  dueDay?: number | null;
  creditLimit?: number | null;
  createdAt: string;
}

export interface CardRecommendation {
  cardId: string;
  cardName: string;
  bankName: string;
  holderName: string;
  last4: string;
  rewardRate: number;
  estimatedRewardAmount: number;
  reason: string;
}

export function getCreditCards(): Promise<CreditCard[]> {
  return getJson<CreditCard[]>('/api/v1/credit-cards');
}

export function createCreditCard(card: Partial<CreditCard>): Promise<CreditCard> {
  return postJson<CreditCard>('/api/v1/credit-cards', card);
}

export function updateCreditCard(id: string, card: Partial<CreditCard>): Promise<CreditCard> {
  return putJson<CreditCard>(`/api/v1/credit-cards/${encodeURIComponent(id)}`, card);
}

export function deleteCreditCard(id: string): Promise<void> {
  return deleteVoid(`/api/v1/credit-cards/${encodeURIComponent(id)}`);
}

export function recordCardPayment(
  id: string,
  payload: { amount: number; sourceAccountId?: string; paymentDate?: string; notes?: string },
): Promise<CreditCard> {
  return postJson<CreditCard>(`/api/v1/credit-cards/${encodeURIComponent(id)}/record-payment`, payload);
}

export function recommendCreditCard(category: string, amount: number): Promise<CardRecommendation[]> {
  return getJson<CardRecommendation[]>(
    `/api/v1/credit-cards/recommend?category=${encodeURIComponent(category)}&amount=${amount}`,
  );
}
