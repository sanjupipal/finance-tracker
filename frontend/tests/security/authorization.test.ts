import { describe, expect, it } from 'vitest';
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
  permissionsFor,
  satisfies,
} from '../../src/security/authorization';
import { PERMISSIONS, isPermission, type Permission } from '../../src/security/permissions';
import { ROLE_PERMISSIONS } from '../../src/security/role-permissions';
import { ROLES, resolveRole } from '../../src/security/roles';
import { SETTINGS_SECTION_POLICIES, canOpenSettingsSection, findSettingsSection } from '../../src/security/settings-sections';
import {
  NAV_ITEMS,
  ROUTE_POLICIES,
  TAB_POLICIES,
  canAccessPath,
  canSeeNavItem,
  firstAccessiblePath,
  findRoutePolicy,
  matchNav,
  routeAccessMatrix,
  tabRequirement,
} from '../../src/security/route-permissions';

const ADMIN_ONLY: Permission[] = [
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
];

const PERSONAL: Permission[] = [
  'profile.view.self',
  'profile.update.self',
  'preferences.view.self',
  'preferences.update.self',
  'notifications.view.self',
  'notifications.update.self',
  'security.password.change.self',
  'security.activity.view.self',
  'security.sessions.manage.self',
];

describe('role resolution', () => {
  it('accepts only exact known roles', () => {
    expect(resolveRole('ADMIN')).toBe('ADMIN');
    expect(resolveRole('USER')).toBe('USER');
    for (const bad of ['admin', 'User', 'ROOT', '', ' ADMIN', null, undefined, 1, {}, ['ADMIN']]) {
      expect(resolveRole(bad)).toBeNull();
    }
  });
});

describe('role → permission policy', () => {
  it('grants USER no administrative permission', () => {
    for (const permission of ADMIN_ONLY) {
      expect(hasPermission('USER', permission)).toBe(false);
    }
  });

  it('grants ADMIN every defined permission explicitly', () => {
    for (const permission of PERMISSIONS) {
      expect(ROLE_PERMISSIONS.ADMIN.has(permission)).toBe(true);
    }
  });

  it('keeps ADMIN a strict superset of USER and USER non-empty', () => {
    expect(ROLE_PERMISSIONS.USER.size).toBeGreaterThan(0);
    for (const permission of ROLE_PERMISSIONS.USER) {
      expect(ROLE_PERMISSIONS.ADMIN.has(permission)).toBe(true);
    }
    expect(ROLE_PERMISSIONS.ADMIN.size).toBeGreaterThan(ROLE_PERMISSIONS.USER.size);
  });

  it('gives USER and ADMIN every personal-settings capability, scoped to self', () => {
    for (const permission of PERSONAL) {
      expect(hasPermission('USER', permission)).toBe(true);
      expect(hasPermission('ADMIN', permission)).toBe(true);
      expect(permission.endsWith('.self')).toBe(true);
    }
  });

  it('gives USER every normal finance capability', () => {
    for (const permission of PERMISSIONS.filter((p) => !ADMIN_ONLY.includes(p))) {
      expect(hasPermission('USER', permission)).toBe(true);
    }
  });

  it('denies unknown roles everything', () => {
    for (const role of ['SUPERUSER', 'admin', '', null, undefined, 42]) {
      expect(permissionsFor(role).size).toBe(0);
      for (const permission of PERMISSIONS) expect(hasPermission(role, permission)).toBe(false);
    }
  });

  it('denies unknown permissions by default, even to ADMIN', () => {
    for (const bogus of ['nope.view', '', 'constructor', '__proto__', 'toString', null, undefined]) {
      expect(isPermission(bogus)).toBe(false);
      expect(hasPermission('ADMIN', bogus)).toBe(false);
    }
  });

  it('evaluates explicit AND / OR combinations and rejects empty lists', () => {
    expect(hasAnyPermission('USER', ['household.manage', 'dashboard.view'])).toBe(true);
    expect(hasAllPermissions('USER', ['household.manage', 'dashboard.view'])).toBe(false);
    expect(hasAllPermissions('ADMIN', ['household.manage', 'dashboard.view'])).toBe(true);
    expect(hasAnyPermission('ADMIN', [])).toBe(false);
    expect(hasAllPermissions('ADMIN', [])).toBe(false);
    expect(satisfies('USER', { anyOf: ['household.manage', 'budgets.view'] })).toBe(true);
    expect(satisfies('USER', { allOf: ['household.manage', 'budgets.view'] })).toBe(false);
    expect(satisfies(null, 'dashboard.view')).toBe(false);
    expect(satisfies('USER', undefined)).toBe(true);
  });

  it('checks roles strictly', () => {
    expect(hasRole('ADMIN', 'ADMIN')).toBe(true);
    expect(hasRole('USER', 'ADMIN')).toBe(false);
    expect(hasRole('USER', ['ADMIN', 'USER'])).toBe(true);
    expect(hasRole('admin', 'ADMIN')).toBe(false);
    expect(hasRole(undefined, ['ADMIN', 'USER'])).toBe(false);
  });
});

describe('route policy table', () => {
  it('has unique paths and a permission on every protected route', () => {
    const paths = ROUTE_POLICIES.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const policy of ROUTE_POLICIES.filter((p) => p.access === 'protected')) {
      expect('requirement' in policy && policy.requirement !== undefined).toBe(true);
    }
  });

  it('only references defined permissions', () => {
    const flat = (r: unknown): unknown[] =>
      typeof r === 'string' ? [r] : r && typeof r === 'object' ? Object.values(r).flat() : [];
    const used = [
      ...ROUTE_POLICIES.flatMap((p) => ('requirement' in p ? flat(p.requirement) : [])),
      ...Object.values(TAB_POLICIES).flatMap((tabs) => Object.values(tabs).flatMap(flat)),
    ];
    for (const permission of used) expect(isPermission(permission)).toBe(true);
  });

  it('lets USER open finance routes and blocks every ADMIN-only route', () => {
    for (const path of ['/', '/dashboard', '/transactions', '/review', '/planning', '/budget', '/subscriptions',
      '/goals', '/insights', '/wealth', '/investments', '/credit-cards', '/settings']) {
      expect(canAccessPath('USER', path)).toBe(true);
    }
    for (const path of ['/assistant', '/import', '/mailbox']) {
      expect(canAccessPath('USER', path)).toBe(false);
      expect(canAccessPath('ADMIN', path)).toBe(true);
    }
  });

  it('gates tabs through query strings', () => {
    expect(canAccessPath('USER', '/transactions?tab=ledger')).toBe(true);
    expect(canAccessPath('USER', '/transactions?tab=review')).toBe(true);
    expect(canAccessPath('USER', '/transactions?tab=sources')).toBe(false);
    expect(canAccessPath('ADMIN', '/transactions?tab=sources')).toBe(true);
    expect(canAccessPath('USER', '/transactions?from=2025-01-01&to=2025-01-31')).toBe(true);
    expect(canAccessPath('USER', '/wealth?tab=accounts#top')).toBe(true);
    expect(tabRequirement('/transactions', 'hasOwnProperty')).toBeUndefined();
  });

  it('denies unknown, guest-only, and unrecognised-role targets', () => {
    expect(canAccessPath('ADMIN', '/nope')).toBe(false);
    expect(canAccessPath('ADMIN', '/login')).toBe(false);
    expect(canAccessPath('ADMIN', '/constructor')).toBe(false);
    for (const role of [null, undefined, 'SUPERUSER', 'admin']) {
      for (const policy of ROUTE_POLICIES) expect(canAccessPath(role, policy.path)).toBe(false);
    }
  });

  it('tolerates trailing slashes', () => {
    expect(findRoutePolicy('/settings/')?.path).toBe('/settings');
    expect(canAccessPath('USER', '/settings/')).toBe(true);
  });

  it('exposes a matrix that matches the policy', () => {
    const matrix = Object.fromEntries(routeAccessMatrix().map((row) => [row.path, row.roles]));
    expect(matrix['/settings']).toEqual([...ROLES]);
    expect(matrix['/assistant']).toEqual(['ADMIN']);
    expect(matrix['/transactions']).toEqual([...ROLES]);
  });
});

describe('navigation policy', () => {
  const visibleTo = (role: string) => NAV_ITEMS.filter((item) => canSeeNavItem(role, item)).map((item) => item.id);

  it('shows USER only finance destinations', () => {
    expect(visibleTo('USER')).toEqual([
      'dashboard',
      'budget',
      'transactions',
      'credit-cards',
      'investments',
      'accounts',
      'review',
      'bills',
      'goals',
      'insights',
      'profile',
      'preferences',
    ]);
  });

  it('shows ADMIN everything, including household settings and the assistant', () => {
    expect(visibleTo('ADMIN')).toEqual(NAV_ITEMS.map((item) => item.id));
  });

  it('shows nothing to unknown roles and offers no safe landing', () => {
    expect(NAV_ITEMS.filter((item) => canSeeNavItem('ghost', item))).toEqual([]);
    expect(firstAccessiblePath('ghost')).toBeNull();
    expect(firstAccessiblePath('USER')).toBe('/');
  });

  it('highlights an item for its legacy aliases', () => {
    expect(matchNav('/mailbox', '')).toBe('transactions');
    expect(matchNav('/planning', '')).not.toBe('transactions');
  });

  it('only links to routes that have a policy', () => {
    for (const item of NAV_ITEMS) expect(findRoutePolicy(item.to.split('?')[0])).toBeDefined();
  });
});

describe('settings section policy', () => {
  const PERSONAL_KEYS = ['profile', 'security', 'preferences', 'notifications'];

  it('lets USER open exactly the personal sections', () => {
    const open = SETTINGS_SECTION_POLICIES.filter((p) => canOpenSettingsSection('USER', p.key)).map((p) => p.key);
    expect(open).toEqual(PERSONAL_KEYS);
    for (const policy of SETTINGS_SECTION_POLICIES) {
      expect(policy.group === 'personal').toBe(PERSONAL_KEYS.includes(policy.key));
    }
  });

  it('lets ADMIN open every section', () => {
    for (const policy of SETTINGS_SECTION_POLICIES) {
      expect(canOpenSettingsSection('ADMIN', policy.key)).toBe(true);
    }
  });

  it('denies unknown sections and unrecognised roles', () => {
    expect(canOpenSettingsSection('ADMIN', 'nope')).toBe(false);
    expect(canOpenSettingsSection('ADMIN', 'constructor')).toBe(false);
    expect(findSettingsSection('overview')).toBeUndefined();
    for (const role of [null, undefined, 'SUPERUSER', 'admin']) {
      for (const policy of SETTINGS_SECTION_POLICIES) {
        expect(canOpenSettingsSection(role, policy.key)).toBe(false);
      }
    }
  });

  it('keeps administration sections on administrative permissions only', () => {
    for (const policy of SETTINGS_SECTION_POLICIES.filter((p) => p.group === 'administration')) {
      expect(satisfies('USER', policy.requirement)).toBe(false);
    }
    for (const policy of SETTINGS_SECTION_POLICIES.filter((p) => p.group === 'personal')) {
      expect(satisfies('USER', policy.requirement)).toBe(true);
    }
  });

  it('has unique section keys', () => {
    const keys = SETTINGS_SECTION_POLICIES.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
