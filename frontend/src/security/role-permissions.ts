import type { Permission } from './permissions';
import type { Role } from './roles';

/** Finance features a signed-in household member may use. The backend scopes every query to the owner. */
const MEMBER_PERMISSIONS = [
  'dashboard.view',
  'insights.view',
  'reference.view',
  'transactions.view',
  'transactions.create',
  'transactions.update',
  'transactions.delete',
  'transactions.review',
  'accounts.view',
  'accounts.manage',
  'budgets.view',
  'budgets.manage',
  'bills.view',
  'bills.manage',
  'goals.view',
  'goals.manage',
  'investments.view',
  'investments.manage',
  'creditcards.view',
  'creditcards.manage',
] as const satisfies readonly Permission[];

/** Own profile, preferences, notifications, and security. Backed by `/api/v1/me/**`, scoped to the caller. */
const PERSONAL_PERMISSIONS = [
  'profile.view.self',
  'profile.update.self',
  'preferences.view.self',
  'preferences.update.self',
  'notifications.view.self',
  'notifications.update.self',
  'security.password.change.self',
  'security.activity.view.self',
  'security.sessions.manage.self',
] as const satisfies readonly Permission[];

/** Platform administration, data pipelines, AI, and configuration. */
const ADMINISTRATOR_PERMISSIONS = [
  'accounts.configure',
  'imports.manage',
  'statements.import',
  'mailbox.access',
  'assistant.access',
  'household.manage',
  'merchant-rules.manage',
  'ai.configure',
  'bank-passwords.manage',
  'backup.manage',
  'rag.manage',
  'security-events.view',
  'diagnostics.view',
  'users.manage',
] as const satisfies readonly Permission[];

/**
 * The single source of truth for role → permission grants. A role not listed here (including any
 * role a future backend might send) receives nothing.
 */
export const ROLE_PERMISSIONS: Readonly<Record<Role, ReadonlySet<Permission>>> = {
  USER: new Set<Permission>([...MEMBER_PERMISSIONS, ...PERSONAL_PERMISSIONS]),
  ADMIN: new Set<Permission>([...MEMBER_PERMISSIONS, ...PERSONAL_PERMISSIONS, ...ADMINISTRATOR_PERMISSIONS]),
};
