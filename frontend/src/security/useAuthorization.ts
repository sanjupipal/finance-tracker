import { useMemo } from 'react';
import { useAuth, type AuthStatus } from '../context/AuthContext';
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
  permissionsFor,
  satisfies,
} from './authorization';
import type { Permission, Requirement } from './permissions';
import { canAccessPath, tabRequirement, type TabbedPath } from './route-permissions';
import { resolveRole, type Role } from './roles';
import { canOpenSettingsSection } from './settings-sections';

export interface Authorization {
  readonly status: AuthStatus;
  /** True only once the backend session has been restored. Nothing is granted before that. */
  readonly isReady: boolean;
  /** The validated role from the backend session, or `null` when loading, signed out, or unrecognised. */
  readonly role: Role | null;
  readonly permissions: ReadonlySet<Permission>;
  can: (permission: Permission) => boolean;
  canAny: (permissions: readonly Permission[]) => boolean;
  canAll: (permissions: readonly Permission[]) => boolean;
  meets: (requirement: Requirement | undefined) => boolean;
  hasRole: (required: Role | readonly Role[]) => boolean;
  canAccessPath: (to: string) => boolean;
  canOpenTab: (path: TabbedPath, tab: string) => boolean;
  canOpenSettingsSection: (key: string) => boolean;
}

/**
 * The one authorization entry point for components. Reads the role from the AuthContext (which
 * is populated only from `/api/v1/auth/me`) and evaluates it against the central policy.
 */
export function useAuthorization(): Authorization {
  const { status, user } = useAuth();
  const isReady = status === 'authenticated' && user !== null;
  const rawRole = isReady ? user.role : null;

  return useMemo<Authorization>(() => {
    const role = resolveRole(rawRole);
    return {
      status,
      isReady,
      role,
      permissions: permissionsFor(role),
      can: (permission) => isReady && hasPermission(role, permission),
      canAny: (permissions) => isReady && hasAnyPermission(role, permissions),
      canAll: (permissions) => isReady && hasAllPermissions(role, permissions),
      meets: (requirement) => isReady && satisfies(role, requirement),
      hasRole: (required) => isReady && hasRole(role, required),
      canAccessPath: (to) => isReady && canAccessPath(role, to),
      canOpenTab: (path, tab) => {
        const requirement = tabRequirement(path, tab);
        return isReady && requirement !== undefined && satisfies(role, requirement);
      },
      canOpenSettingsSection: (key) => isReady && canOpenSettingsSection(role, key),
    };
  }, [status, isReady, rawRole]);
}

export function usePermission(permission: Permission): boolean {
  return useAuthorization().can(permission);
}

export function useRole(): Role | null {
  return useAuthorization().role;
}

export interface ActionAccess {
  readonly allowed: boolean;
  /** Set when the control stays visible but disabled; show it as a tooltip / helper text. */
  readonly disabledReason: string | undefined;
}

/** For controls kept visible for discoverability: disabled, with an explanation, instead of a doomed request. */
export function useActionAccess(permission: Permission, reason = 'Your role does not allow this action.'): ActionAccess {
  const allowed = useAuthorization().can(permission);
  return { allowed, disabledReason: allowed ? undefined : reason };
}

export interface TabDescriptor<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly badge?: number;
}

/**
 * Filters a page's tabs to those the user may open and resolves the active tab, falling back to
 * the first permitted one. `activeTab` is `null` when the user may open none of them.
 */
export function useTabAccess<T extends string>(
  path: TabbedPath,
  tabs: readonly TabDescriptor<T>[],
  requested: T,
): { visibleTabs: TabDescriptor<T>[]; activeTab: T | null } {
  const { canOpenTab } = useAuthorization();
  return useMemo(() => {
    const visibleTabs = tabs.filter((tab) => canOpenTab(path, tab.id));
    const activeTab = visibleTabs.some((tab) => tab.id === requested) ? requested : (visibleTabs[0]?.id ?? null);
    return { visibleTabs, activeTab };
  }, [canOpenTab, path, tabs, requested]);
}
