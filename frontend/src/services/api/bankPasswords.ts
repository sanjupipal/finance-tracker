import { deleteVoid, getJson, patchJson, postJson } from '../http/client';

export interface VaultStatus {
  configured: boolean;
  activeKeyVersion: number;
  totalRules: number;
  lockedRules: number;
}

export interface BankPasswordConfig {
  id: string;
  personId?: string;
  bankKey: string;
  bankDisplayName: string;
  statementKind: string;
  accountLast4?: string;
  passwordMode: 'MANUAL' | 'DOCUMENTED_TEMPLATE' | 'EMAIL_HINT';
  templateCode?: string;
  maskedHint: string;
  keyVersion: number;
  enabled: boolean;
  failedAttempts: number;
  maxAttempts: number;
  locked: boolean;
  lockedUntil?: string;
  lastUsedAt?: string;
  lastStatus?: string;
}

export interface BankPasswordTemplate {
  bankKey: string;
  bankDisplayName: string;
  statementKind: string;
  templateCode: string;
  patternLabel: string;
  exampleFormat: string;
  confidence: string;
}

export interface SaveBankPasswordPayload {
  personId?: string;
  bankKey: string;
  bankDisplayName: string;
  statementKind: string;
  accountLast4?: string;
  passwordMode: string;
  templateCode?: string;
  secretPassword: string;
  maxAttempts?: number;
}

export function getVaultStatus(): Promise<VaultStatus> {
  return getJson<VaultStatus>('/api/v1/settings/bank-passwords/status');
}

export function listBankPasswordTemplates(): Promise<BankPasswordTemplate[]> {
  return getJson<BankPasswordTemplate[]>('/api/v1/settings/bank-passwords/templates');
}

export function listBankPasswords(personId?: string): Promise<BankPasswordConfig[]> {
  const q = personId ? `?personId=${encodeURIComponent(personId)}` : '';
  return getJson<BankPasswordConfig[]>(`/api/v1/settings/bank-passwords${q}`);
}

export function createBankPassword(payload: SaveBankPasswordPayload): Promise<BankPasswordConfig> {
  return postJson<BankPasswordConfig>('/api/v1/settings/bank-passwords', payload);
}

export function updateBankPassword(
  id: string,
  payload: Partial<SaveBankPasswordPayload> & { enabled?: boolean; resetLock?: boolean },
): Promise<BankPasswordConfig> {
  return patchJson<BankPasswordConfig>(`/api/v1/settings/bank-passwords/${encodeURIComponent(id)}`, payload);
}

export function deleteBankPassword(id: string, personId?: string): Promise<void> {
  const q = personId ? `?personId=${encodeURIComponent(personId)}` : '';
  return deleteVoid(`/api/v1/settings/bank-passwords/${encodeURIComponent(id)}${q}`);
}

export function rotateVaultKeys(personId?: string): Promise<{ rotated: number; activeKeyVersion: number }> {
  const q = personId ? `?personId=${encodeURIComponent(personId)}` : '';
  return postJson<{ rotated: number; activeKeyVersion: number }>(
    `/api/v1/settings/bank-passwords/rotate-keys${q}`,
    {},
  );
}
