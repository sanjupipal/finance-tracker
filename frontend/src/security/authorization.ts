import { isPermission, type Permission, type Requirement } from './permissions';
import { ROLE_PERMISSIONS } from './role-permissions';
import { resolveRole, type Role } from './roles';

/** Pure authorization logic shared by hooks, guards, the router, and navigation. No React here. */

const NO_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>();

export function permissionsFor(role: unknown): ReadonlySet<Permission> {
  const resolved = resolveRole(role);
  return resolved ? ROLE_PERMISSIONS[resolved] : NO_PERMISSIONS;
}

/** Deny-by-default: unknown role, unknown permission, or missing role all return `false`. */
export function hasPermission(role: unknown, permission: unknown): boolean {
  if (!isPermission(permission)) return false;
  return permissionsFor(role).has(permission);
}

export function hasAnyPermission(role: unknown, permissions: readonly unknown[]): boolean {
  return permissions.length > 0 && permissions.some((permission) => hasPermission(role, permission));
}

export function hasAllPermissions(role: unknown, permissions: readonly unknown[]): boolean {
  return permissions.length > 0 && permissions.every((permission) => hasPermission(role, permission));
}

export function hasRole(role: unknown, required: Role | readonly Role[]): boolean {
  const resolved = resolveRole(role);
  if (!resolved) return false;
  return typeof required === 'string' ? resolved === required : required.includes(resolved);
}

export function satisfies(role: unknown, requirement: Requirement | undefined): boolean {
  if (requirement === undefined) return true;
  if (typeof requirement === 'string') return hasPermission(role, requirement);
  if ('anyOf' in requirement) return hasAnyPermission(role, requirement.anyOf);
  return hasAllPermissions(role, requirement.allOf);
}
