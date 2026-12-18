/**
 * Test oracle for the backend authorization rules (`SecurityConfig`, first matching rule wins).
 *
 * This is deliberately an independent restatement of the backend rules, NOT derived from the
 * frontend permission tables, so a frontend change cannot silently move the goalposts.
 *
 *   USER + ADMIN : /api/v1/{dashboard,inbox,duplicates,transactions,budgets,goals,investments,
 *                  bills,subscriptions,credit-cards,accounts}/** , /api/v1/net-worth,
 *                  /api/v1/insights, GET /api/v1/settings/{categories,persons,accounts},
 *                  POST /api/v1/settings/{person,account}
 *                  /api/v1/me/** (the caller's own profile, preferences, notifications, password,
 *                  security activity and sessions; always scoped to the caller)
 *   authenticated: /api/v1/auth/me, /api/v1/auth/logout
 *   ADMIN only   : everything else under /api/v1/** and /assistant/**
 */
import type { Permission } from '../../src/security/permissions';

const SHARED_PREFIXES = [
  'dashboard',
  'inbox',
  'duplicates',
  'transactions',
  'budgets',
  'goals',
  'investments',
  'bills',
  'subscriptions',
  'credit-cards',
  'accounts',
] as const;

const SHARED_EXACT = new Set(['/api/v1/net-worth', '/api/v1/insights']);
const SHARED_SETTINGS_GET = new Set(['categories', 'persons', 'accounts']);
const SHARED_SETTINGS_POST = new Set(['person', 'account']);

/** Strips query string / fragment and a trailing slash; the backend matches on the path only. */
export function normalizePathname(urlPath: string): string {
  const base = urlPath.split('#')[0].split('?')[0];
  const path = base.length > 1 ? base.replace(/\/+$/, '') : base;
  return path;
}

function matchesPrefix(path: string, prefix: string): boolean {
  // Ant-style `/prefix/**` also matches `/prefix` itself.
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** True when the request is governed by the default-deny ADMIN rule (i.e. USER would get 403). */
export function isAdminOnly(method: string, urlPath: string): boolean {
  const verb = method.toUpperCase();
  const path = normalizePathname(urlPath);

  const guarded = matchesPrefix(path, '/api/v1') || matchesPrefix(path, '/assistant');
  if (!guarded) return false;

  if (matchesPrefix(path, '/api/v1/auth')) return false; // login/register/me/logout are not role-gated
  if (SHARED_EXACT.has(path)) return false;
  if (matchesPrefix(path, '/api/v1/me')) return false; // personal settings: USER + ADMIN, own data only
  if (SHARED_PREFIXES.some((segment) => matchesPrefix(path, `/api/v1/${segment}`))) return false;

  const settings = /^\/api\/v1\/settings\/([^/]+)$/.exec(path);
  if (settings) {
    const [, leaf] = settings;
    if (verb === 'GET' && SHARED_SETTINGS_GET.has(leaf)) return false;
    if (verb === 'POST' && SHARED_SETTINGS_POST.has(leaf)) return false;
  }
  return true;
}

export interface AdminEndpointRule {
  /** Path prefix (matched with the same `/**` semantics as the backend). */
  readonly prefix: string;
  /** The frontend permission whose absence must hide / not request this endpoint. */
  readonly permission: Permission;
}

/**
 * Every admin-only endpoint prefix the frontend service layer calls, mapped to the capability
 * that gates it in the UI. When someone adds an admin-only endpoint to `src/services/api` the
 * static test in apiProtection.test.tsx fails until a row is added here.
 */
export const ADMIN_ENDPOINT_PERMISSIONS: readonly AdminEndpointRule[] = [
  { prefix: '/api/v1/settings-center/household-preferences', permission: 'household.manage' },
  { prefix: '/api/v1/settings-center/members', permission: 'household.manage' },
  { prefix: '/api/v1/settings-center/overview', permission: 'household.manage' },
  { prefix: '/api/v1/settings-center/accounts', permission: 'accounts.configure' },
  { prefix: '/api/v1/settings-center/cards', permission: 'accounts.configure' },
  { prefix: '/api/v1/settings-center/rules', permission: 'merchant-rules.manage' },
  { prefix: '/api/v1/settings-center/backup', permission: 'backup.manage' },
  { prefix: '/api/v1/settings-center/storage', permission: 'backup.manage' },
  { prefix: '/api/v1/settings-center/rag', permission: 'rag.manage' },
  { prefix: '/api/v1/settings-center/diagnostics', permission: 'diagnostics.view' },
  { prefix: '/api/v1/settings-center/security-events', permission: 'security-events.view' },
  { prefix: '/api/v1/settings/bank-passwords', permission: 'bank-passwords.manage' },
  { prefix: '/api/v1/settings/rules', permission: 'merchant-rules.manage' },
  { prefix: '/api/v1/settings/rule', permission: 'merchant-rules.manage' },
  { prefix: '/api/v1/settings/export', permission: 'backup.manage' },
  { prefix: '/api/v1/settings/import', permission: 'backup.manage' },
  { prefix: '/api/v1/settings/person', permission: 'accounts.configure' }, // PUT/DELETE /{id}
  { prefix: '/api/v1/settings/account', permission: 'accounts.configure' }, // PUT/DELETE /{id}
  { prefix: '/api/v1/import', permission: 'imports.manage' },
  { prefix: '/api/v1/statements', permission: 'statements.import' },
  { prefix: '/api/v1/mailbox', permission: 'mailbox.access' },
  { prefix: '/api/v1/chat', permission: 'assistant.access' },
  { prefix: '/api/v1/assistant', permission: 'assistant.access' },
  { prefix: '/assistant', permission: 'assistant.access' },
  { prefix: '/api/v1/tags', permission: 'merchant-rules.manage' },
  { prefix: '/api/v1/admin', permission: 'users.manage' },
];

/** The permission that gates `urlPath`, or undefined when no mapping row covers it. */
export function permissionForAdminPath(urlPath: string): Permission | undefined {
  const path = normalizePathname(urlPath);
  // Longest prefix wins so `/settings/rules` is not shadowed by `/settings/rule`.
  const rule = [...ADMIN_ENDPOINT_PERMISSIONS]
    .sort((a, b) => b.prefix.length - a.prefix.length)
    .find((candidate) => matchesPrefix(path, candidate.prefix));
  return rule?.permission;
}
