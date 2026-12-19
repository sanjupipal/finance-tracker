import { satisfies } from './authorization';
import type { Requirement } from './permissions';
import { ROLES, type Role } from './roles';

/**
 * Central route, tab, and navigation policy. The router, the primary navigation, the More and
 * profile menus, and dashboard shortcuts all read from here, so there is exactly one place that
 * says who may see what. Pure data + pure functions: no React imports.
 */

export interface RoutePolicy {
  readonly path: string;
  readonly title: string;
  /** `guest`: only for signed-out visitors (login/register). `protected`: needs a session. */
  readonly access: 'guest' | 'protected';
  /** Omitted on a protected route means "any authenticated user", not "anyone". */
  readonly requirement?: Requirement;
}

export const ROUTE_POLICIES = [
  { path: '/login', title: 'Sign in', access: 'guest' },
  { path: '/register', title: 'Create account', access: 'guest' },

  { path: '/', title: 'Overview', access: 'protected', requirement: 'dashboard.view' },
  { path: '/dashboard', title: 'Overview (alias)', access: 'protected', requirement: 'dashboard.view' },
  { path: '/transactions', title: 'Transactions', access: 'protected', requirement: 'transactions.view' },
  { path: '/review', title: 'Review queue (alias)', access: 'protected', requirement: 'transactions.review' },
  { path: '/import', title: 'Import (alias)', access: 'protected', requirement: 'imports.manage' },
  { path: '/mailbox', title: 'Mailbox (alias)', access: 'protected', requirement: 'mailbox.access' },
  {
    path: '/planning',
    title: 'Planning',
    access: 'protected',
    requirement: { anyOf: ['budgets.view', 'bills.view', 'goals.view'] },
  },
  { path: '/budget', title: 'Budgets (alias)', access: 'protected', requirement: 'budgets.view' },
  { path: '/subscriptions', title: 'Bills (alias)', access: 'protected', requirement: 'bills.view' },
  { path: '/goals', title: 'Goals (alias)', access: 'protected', requirement: 'goals.view' },
  { path: '/insights', title: 'Insights', access: 'protected', requirement: 'insights.view' },
  {
    path: '/wealth',
    title: 'Wealth',
    access: 'protected',
    requirement: { anyOf: ['accounts.view', 'investments.view', 'creditcards.view'] },
  },
  { path: '/investments', title: 'Investments (alias)', access: 'protected', requirement: 'investments.view' },
  { path: '/credit-cards', title: 'Credit cards (alias)', access: 'protected', requirement: 'creditcards.view' },
  { path: '/assistant', title: 'AI assistant', access: 'protected', requirement: 'assistant.access' },
  {
    path: '/settings',
    title: 'Settings',
    access: 'protected',
    // Every role reaches Settings for its own account; each section applies its own requirement
    // (see settings-sections.ts), so administration stays hidden and denied for non-admins.
    requirement: {
      anyOf: [
        'profile.view.self',
        'preferences.view.self',
        'notifications.view.self',
        'security.password.change.self',
        'household.manage',
        'merchant-rules.manage',
        'ai.configure',
        'security-events.view',
        'backup.manage',
        'diagnostics.view',
      ],
    },
  },
] as const satisfies readonly RoutePolicy[];

export type AppPath = (typeof ROUTE_POLICIES)[number]['path'];

/** Tabs inside a page. A tab the user cannot use is not rendered and its data is never requested. */
export const TAB_POLICIES = {
  '/transactions': {
    ledger: 'transactions.view',
    review: 'transactions.review',
    sources: { anyOf: ['imports.manage', 'statements.import', 'mailbox.access'] },
  },
  '/planning': {
    budgets: 'budgets.view',
    bills: 'bills.view',
    goals: 'goals.view',
  },
  '/wealth': {
    accounts: 'accounts.view',
    investments: 'investments.view',
    cards: 'creditcards.view',
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, Requirement>>>>;

export type TabbedPath = keyof typeof TAB_POLICIES;

export function tabRequirement(path: TabbedPath, tab: string): Requirement | undefined {
  const tabs: Readonly<Record<string, Requirement>> = TAB_POLICIES[path];
  return Object.hasOwn(tabs, tab) ? tabs[tab] : undefined;
}

// ── Navigation ────────────────────────────────────────────────────────────────

/** `primary`: the bar. `money`/`plan`/`analyse`: groups inside More. `account`: the profile menu. */
export type NavGroup = 'primary' | 'money' | 'plan' | 'analyse' | 'account';

export interface NavItem {
  readonly id: string;
  /** A protected route, optionally with the tab it opens. */
  readonly to: AppPath | `${TabbedPath}?tab=${string}` | `/settings?section=${string}`;
  readonly label: string;
  readonly group: NavGroup;
  /** A primary item the phone bar has no room for: below 768 px it is listed in this More group. */
  readonly phoneGroup?: 'money';
  /** Only where the target page is open to more people than the item is meant for. */
  readonly requirement?: Requirement;
}

/** In display order. Visibility is derived from the target route and tab policies (`canSeeNavItem`). */
export const NAV_ITEMS = [
  { id: 'dashboard', to: '/', label: 'Dashboard', group: 'primary' },
  { id: 'budget', to: '/planning?tab=budgets', label: 'Budget', group: 'primary' },
  { id: 'transactions', to: '/transactions', label: 'Transactions', group: 'primary' },
  { id: 'credit-cards', to: '/wealth?tab=cards', label: 'Credit Cards', group: 'primary', phoneGroup: 'money' },
  { id: 'investments', to: '/wealth?tab=investments', label: 'Investments', group: 'primary', phoneGroup: 'money' },
  { id: 'accounts', to: '/wealth?tab=accounts', label: 'Accounts & net worth', group: 'money' },
  { id: 'review', to: '/transactions?tab=review', label: 'Review', group: 'money' },
  { id: 'sources', to: '/transactions?tab=sources', label: 'Import & sources', group: 'money' },
  { id: 'bills', to: '/planning?tab=bills', label: 'Bills & subscriptions', group: 'plan' },
  { id: 'goals', to: '/planning?tab=goals', label: 'Goals', group: 'plan' },
  { id: 'insights', to: '/insights', label: 'Insights', group: 'analyse' },
  { id: 'assistant', to: '/assistant', label: 'Assistant', group: 'analyse' },
  { id: 'profile', to: '/settings?section=profile', label: 'Profile', group: 'account' },
  { id: 'preferences', to: '/settings?section=preferences', label: 'Account settings', group: 'account' },
  { id: 'household', to: '/settings?section=household', label: 'Household settings', group: 'account', requirement: 'household.manage' },
] as const satisfies readonly NavItem[];

export type NavId = (typeof NAV_ITEMS)[number]['id'];

export function canSeeNavItem(role: unknown, item: NavItem): boolean {
  return canAccessPath(role, item.to) && (item.requirement === undefined || satisfies(role, item.requirement));
}

/** Settings has no single item: its links live in the profile menu. */
export type NavMatch = NavId | 'settings';

/**
 * The destination a URL belongs to, tab-aware and including legacy aliases. Review and sources stay
 * under Transactions. A missing or unknown tab means the page's default tab.
 */
export function matchNav(pathname: string, search: string): NavMatch | null {
  const path = normalizePath(pathname);
  const tab = new URLSearchParams(search).get('tab');
  const planning = (fallback: NavId): NavId =>
    tab === 'budgets' ? 'budget' : tab === 'bills' ? 'bills' : tab === 'goals' ? 'goals' : fallback;
  const wealth = (fallback: NavId): NavId =>
    tab === 'accounts' ? 'accounts' : tab === 'investments' ? 'investments' : tab === 'cards' ? 'credit-cards' : fallback;
  switch (path) {
    case '/':
    case '/dashboard':
      return 'dashboard';
    case '/transactions':
    case '/review':
    case '/import':
    case '/mailbox':
      return 'transactions';
    case '/planning':
    case '/budget':
      return planning('budget');
    case '/subscriptions':
      return planning('bills');
    case '/goals':
      return planning('goals');
    case '/wealth':
      return wealth('accounts');
    case '/investments':
      return wealth('investments');
    case '/credit-cards':
      return wealth('credit-cards');
    case '/insights':
      return 'insights';
    case '/assistant':
      return 'assistant';
    case '/settings':
      return 'settings';
    default:
      return null;
  }
}

/** Pages listed inside More that also belong to a destination in the bar, per their tab strip. */
const NAV_PARENTS: Partial<Record<NavMatch, NavId>> = { bills: 'budget', goals: 'budget', accounts: 'credit-cards' };

export function navParent(match: NavMatch | null): NavId | null {
  return (match && NAV_PARENTS[match]) ?? null;
}

// ── Resolution helpers ────────────────────────────────────────────────────────

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export function findRoutePolicy(pathname: string): RoutePolicy | undefined {
  const normalized = normalizePath(pathname);
  return ROUTE_POLICIES.find((policy) => policy.path === normalized);
}

function isTabbedPath(path: string): path is TabbedPath {
  return Object.hasOwn(TAB_POLICIES, path);
}

/**
 * Whether `role` may open an in-app link such as `/transactions?tab=sources`.
 * Deny-by-default: a path with no policy, or a guest-only path, is never accessible this way.
 */
export function canAccessPath(role: unknown, to: string): boolean {
  const [rawPath = '', query = ''] = to.split('#')[0].split('?');
  const policy = findRoutePolicy(rawPath);
  if (!policy || policy.access !== 'protected') return false;
  if (!satisfies(role, policy.requirement)) return false;
  const path = normalizePath(rawPath);
  if (isTabbedPath(path)) {
    const tab = new URLSearchParams(query).get('tab');
    if (tab) {
      const requirement = tabRequirement(path, tab);
      if (requirement !== undefined && !satisfies(role, requirement)) return false;
    }
  }
  return true;
}

/** The first top-level destination `role` may open; a safe landing spot that never loops back. */
export function firstAccessiblePath(role: unknown): NavItem['to'] | null {
  const item = NAV_ITEMS.find((candidate) => canSeeNavItem(role, candidate));
  return item ? item.to : null;
}

/** For documentation and tests: permissions each role holds on every protected route. */
export function routeAccessMatrix(): Array<{ path: string; requirement: Requirement | undefined; roles: Role[] }> {
  return ROUTE_POLICIES.filter((policy) => policy.access === 'protected').map((policy) => ({
    path: policy.path,
    requirement: 'requirement' in policy ? policy.requirement : undefined,
    roles: ROLES.filter((role) => canAccessPath(role, policy.path)),
  }));
}
