/**
 * Capability identifiers. Components ask "can the user do X", never "is the user an ADMIN".
 *
 * Each identifier mirrors an authorization rule in the backend `SecurityConfig`
 * (see docs/security/FRONTEND_ACCESS_MATRIX.md). Adding one here does not grant it to anybody:
 * grants live only in `role-permissions.ts`, and unknown permissions are denied by default.
 */
export const PERMISSIONS = [
  // ── Household finance: allowed for USER and ADMIN (owner-scoped by the backend) ──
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
  // ── Personal settings: every signed-in role, own data only (`/api/v1/me/**`) ──
  'profile.view.self',
  'profile.update.self',
  'preferences.view.self',
  'preferences.update.self',
  'notifications.view.self',
  'notifications.update.self',
  'security.password.change.self',
  'security.activity.view.self',
  'security.sessions.manage.self',
  // ── Administration: ADMIN only (default-deny `/api/v1/**` rule in the backend) ──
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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

/** A single permission, or an explicit OR / AND over several. Never an implicit combination. */
export type Requirement =
  | Permission
  | { readonly anyOf: readonly Permission[] }
  | { readonly allOf: readonly Permission[] };
