import { satisfies } from './authorization';
import type { Requirement } from './permissions';
import { ROLES, type Role } from './roles';

/**
 * Central route, tab, and navigation policy. The router, the sidebar, the mobile tab bar, the
 * "More" sheet, and dashboard shortcuts all read from here, so there is exactly one place that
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

export type NavPlacement = 'desktop-primary' | 'desktop-utility' | 'mobile-tab' | 'mobile-more';

export interface NavItem {
  readonly id: string;
  readonly to: AppPath;
  readonly label: string;
  readonly end?: boolean;
  /** Paths (including legacy aliases) that should highlight this item. */
  readonly activePaths: readonly AppPath[];
  readonly placements: readonly NavPlacement[];
  readonly placementLabels?: Readonly<Partial<Record<NavPlacement, string>>>;
}

/** Visibility is derived from the target route's policy; nav items carry no permissions of their own. */
export const NAV_ITEMS = [
  {
    id: 'overview',
    to: '/',
    label: 'Overview',
    end: true,
    activePaths: ['/', '/dashboard'],
    placements: ['desktop-primary', 'mobile-tab'],
  },
  {
    id: 'transactions',
    to: '/transactions',
    label: 'Transactions',
    activePaths: ['/transactions', '/import', '/mailbox', '/review'],
    placements: ['desktop-primary', 'mobile-tab'],
    placementLabels: { 'mobile-tab': 'Ledger' },
  },
  {
    id: 'planning',
    to: '/planning',
    label: 'Planning',
    activePaths: ['/planning', '/budget', '/subscriptions', '/goals'],
    placements: ['desktop-primary', 'mobile-tab'],
    placementLabels: { 'mobile-tab': 'Plan' },
  },
  {
    id: 'insights',
    to: '/insights',
    label: 'Insights',
    activePaths: ['/insights'],
    placements: ['desktop-primary', 'mobile-more'],
    placementLabels: { 'mobile-more': 'Financial Insights' },
  },
  {
    id: 'wealth',
    to: '/wealth',
    label: 'Wealth',
    activePaths: ['/wealth', '/investments', '/credit-cards'],
    placements: ['desktop-primary', 'mobile-more'],
    placementLabels: { 'mobile-more': 'Investments & Assets' },
  },
  {
    id: 'assistant',
    to: '/assistant',
    label: 'Ask AI',
    activePaths: ['/assistant'],
    placements: ['desktop-utility', 'mobile-more'],
    placementLabels: { 'mobile-more': 'AI Financial Assistant' },
  },
  {
    id: 'settings',
    to: '/settings',
    label: 'Settings',
    activePaths: ['/settings'],
    placements: ['desktop-utility', 'mobile-more'],
    placementLabels: { 'mobile-more': 'Settings & Rules' },
  },
] as const satisfies readonly NavItem[];

export function navItemLabel(item: NavItem, placement: NavPlacement): string {
  return item.placementLabels?.[placement] ?? item.label;
}

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  return (item.activePaths as readonly string[]).includes(normalizePath(pathname));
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
export function firstAccessiblePath(role: unknown): AppPath | null {
  const item = NAV_ITEMS.find((candidate) => canAccessPath(role, candidate.to));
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
