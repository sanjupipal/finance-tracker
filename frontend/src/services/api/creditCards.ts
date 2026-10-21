import { getJson, postJson, deleteVoid } from '../http/client';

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

const API_ROOT = import.meta.env.VITE_API_BASE_URL || '';

export function getCreditCards(): Promise<CreditCard[]> {
  return getJson<CreditCard[]>('/api/v1/credit-cards');
}

export function createCreditCard(card: Partial<CreditCard>): Promise<CreditCard> {
  return postJson<CreditCard>('/api/v1/credit-cards', card);
}

export async function updateCreditCard(id: string, card: Partial<CreditCard>): Promise<CreditCard> {
  const response = await fetch(`${API_ROOT}/api/v1/credit-cards/${id}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(card),
  });
  if (!response.ok) throw new Error('Failed to update credit card');
  return response.json() as Promise<CreditCard>;
}

export function deleteCreditCard(id: string): Promise<void> {
  return deleteVoid(`/api/v1/credit-cards/${id}`);
}

export function recommendCreditCard(category: string, amount: number): Promise<CardRecommendation[]> {
  return getJson<CardRecommendation[]>(`/api/v1/credit-cards/recommend?category=${encodeURIComponent(category)}&amount=${amount}`);
}
