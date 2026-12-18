import type { ReactNode } from 'react';
import type { Permission } from './permissions';
import type { Role } from './roles';
import { useAuthorization } from './useAuthorization';

interface PermissionGuardProps {
  /** A single permission that must be held. */
  permission?: Permission;
  /** At least one of these must be held (explicit OR). */
  anyOf?: readonly Permission[];
  /** Every one of these must be held (explicit AND). */
  allOf?: readonly Permission[];
  /** Restrict to specific role(s). Prefer permissions; use this only for genuinely role-shaped UI. */
  role?: Role | readonly Role[];
  /** Rendered when access is denied (nothing by default). */
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Renders `children` only when every supplied condition passes. With no condition supplied, or
 * while the session is still loading, nothing is granted.
 */
export function PermissionGuard({ permission, anyOf, allOf, role, fallback = null, children }: PermissionGuardProps) {
  const auth = useAuthorization();
  const hasCondition = permission !== undefined || anyOf !== undefined || allOf !== undefined || role !== undefined;

  const allowed =
    hasCondition &&
    auth.isReady &&
    (permission === undefined || auth.can(permission)) &&
    (anyOf === undefined || auth.canAny(anyOf)) &&
    (allOf === undefined || auth.canAll(allOf)) &&
    (role === undefined || auth.hasRole(role));

  return <>{allowed ? children : fallback}</>;
}
