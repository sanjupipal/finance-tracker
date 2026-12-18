import { satisfies } from './authorization';
import type { Requirement } from './permissions';

/**
 * Settings are split into Personal (own account, every signed-in role) and Administration
 * (household / system, ADMIN only). The settings page, its navigation, the overview cards and
 * direct `?section=` URLs all read this one table.
 */
export type SettingsGroup = 'personal' | 'administration';

export interface SettingsSectionPolicy {
  readonly key: string;
  readonly group: SettingsGroup;
  readonly requirement: Requirement;
}

export const SETTINGS_SECTION_POLICIES = [
  // Personal
  { key: 'profile', group: 'personal', requirement: 'profile.view.self' },
  {
    key: 'security',
    group: 'personal',
    requirement: {
      anyOf: ['security.password.change.self', 'security.activity.view.self', 'security.sessions.manage.self'],
    },
  },
  { key: 'preferences', group: 'personal', requirement: 'preferences.view.self' },
  { key: 'notifications', group: 'personal', requirement: 'notifications.view.self' },
  // Administration
  { key: 'household', group: 'administration', requirement: 'household.manage' },
  { key: 'accounts', group: 'administration', requirement: 'household.manage' },
  { key: 'rules', group: 'administration', requirement: 'merchant-rules.manage' },
  { key: 'automation', group: 'administration', requirement: 'household.manage' },
  { key: 'budgets', group: 'administration', requirement: 'household.manage' },
  { key: 'statement', group: 'administration', requirement: 'household.manage' },
  { key: 'integrations', group: 'administration', requirement: 'household.manage' },
  { key: 'ai', group: 'administration', requirement: 'ai.configure' },
  { key: 'security-events', group: 'administration', requirement: 'security-events.view' },
  { key: 'backup', group: 'administration', requirement: 'backup.manage' },
  { key: 'diagnostics', group: 'administration', requirement: 'diagnostics.view' },
] as const satisfies readonly SettingsSectionPolicy[];

export type SettingsSectionKey = (typeof SETTINGS_SECTION_POLICIES)[number]['key'];

/** The overview is the landing view for everyone; it lists only the sections the user may open. */
export const SETTINGS_OVERVIEW_KEY = 'overview';

export function findSettingsSection(key: string): SettingsSectionPolicy | undefined {
  return SETTINGS_SECTION_POLICIES.find((policy) => policy.key === key);
}

/** Deny-by-default: an unknown section key is never openable. */
export function canOpenSettingsSection(role: unknown, key: string): boolean {
  const policy = findSettingsSection(key);
  return policy !== undefined && satisfies(role, policy.requirement);
}
