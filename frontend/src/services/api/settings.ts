import { getJson, postJson } from '../http/client';
import type {
  Account,
  BackupResult,
  Category,
  Person,
  RuleView,
  SettingsData,
} from '../../types/domain';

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

export function createAccount(
  name: string,
  institution: string,
  accountType: string,
): Promise<Account> {
  return postJson<Account>('/api/v1/settings/account', { name, institution, accountType });
}

export function createRule(
  pattern: string,
  merchantName: string,
  categoryId: string,
): Promise<RuleView> {
  return postJson<RuleView>('/api/v1/settings/rule', { pattern, merchantName, categoryId });
}

export function exportBackup(): Promise<Record<string, unknown>> {
  return getJson<Record<string, unknown>>('/api/v1/settings/export');
}

export function importBackup(data: Record<string, unknown>): Promise<BackupResult> {
  return postJson<BackupResult>('/api/v1/settings/import', data);
}
