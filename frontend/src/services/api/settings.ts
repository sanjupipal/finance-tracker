import { deleteVoid, getJson, postJson, putJson } from '../http/client';
import type {
  Account,
  BackupResult,
  Category,
  Person,
  RuleView,
  SettingsData,
} from '../../types/domain';

/** Persons, accounts and categories: readable by every signed-in role (no ADMIN-only rules request). */
export type ReferenceData = Omit<SettingsData, 'rules'>;

export function loadReferenceData(): Promise<ReferenceData> {
  return Promise.all([
    getJson<Person[]>('/api/v1/settings/persons'),
    getJson<Account[]>('/api/v1/settings/accounts'),
    getJson<Category[]>('/api/v1/settings/categories'),
  ]).then(([persons, accounts, categories]) => ({ persons, accounts, categories }));
}

/** Full settings incl. merchant rules (ADMIN-only). Use only from the admin settings center. */
export function loadSettings(): Promise<SettingsData> {
  return Promise.all([
    getJson<Person[]>('/api/v1/settings/persons'),
    getJson<Account[]>('/api/v1/settings/accounts'),
    getJson<RuleView[]>('/api/v1/settings/rules'),
    getJson<Category[]>('/api/v1/settings/categories'),
  ]).then(([persons, accounts, rules, categories]) => ({
    persons,
    accounts,
    rules,
    categories,
  }));
}

export function createPerson(name: string, monthlyIncome: string): Promise<Person> {
  return postJson<Person>('/api/v1/settings/person', {
    name,
    monthlyIncome: Number(monthlyIncome),
  });
}

export function updatePerson(id: string, name: string, monthlyIncome: number): Promise<Person> {
  return putJson<Person>(`/api/v1/settings/person/${encodeURIComponent(id)}`, { name, monthlyIncome });
}

export function createAccount(
  name: string,
  institution: string,
  accountType: string,
  extra?: { personId?: string; currentBalance?: number; creditLimit?: number; includeInSafeToSpend?: boolean },
): Promise<Account> {
  return postJson<Account>('/api/v1/settings/account', {
    name,
    institution,
    accountType,
    ...(extra || {}),
  });
}

export function updateAccount(
  id: string,
  payload: {
    name: string;
    institution: string;
    accountType: string;
    personId?: string;
    currentBalance?: number;
    creditLimit?: number;
    includeInSafeToSpend?: boolean;
  },
): Promise<Account> {
  return putJson<Account>(`/api/v1/settings/account/${encodeURIComponent(id)}`, payload);
}

export function archiveAccount(id: string): Promise<void> {
  return deleteVoid(`/api/v1/settings/account/${encodeURIComponent(id)}`);
}

export function createRule(pattern: string, merchantName: string, categoryId: string): Promise<RuleView> {
  return postJson<RuleView>('/api/v1/settings/rule', { pattern, merchantName, categoryId });
}

export function updateRule(
  id: string,
  pattern: string,
  merchantName: string,
  categoryId: string,
): Promise<RuleView> {
  return putJson<RuleView>(`/api/v1/settings/rule/${encodeURIComponent(id)}`, {
    pattern,
    merchantName,
    categoryId,
  });
}

export function deleteRule(id: string): Promise<void> {
  return deleteVoid(`/api/v1/settings/rule/${encodeURIComponent(id)}`);
}

export function exportBackup(): Promise<Record<string, unknown>> {
  return getJson<Record<string, unknown>>('/api/v1/settings/export');
}

export function importBackup(data: Record<string, unknown>): Promise<BackupResult> {
  return postJson<BackupResult>('/api/v1/settings/import', data);
}
