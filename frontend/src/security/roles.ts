/**
 * Roles issued by the backend (`/api/v1/auth/me`). The backend session is the only source of
 * truth for a user's role; nothing in the UI (URL, storage, props) may supply or override it.
 */
export const ROLES = ['ADMIN', 'USER'] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Narrows an untrusted role string; unknown, missing, or differently-cased roles resolve to `null`. */
export function resolveRole(value: unknown): Role | null {
  return isRole(value) ? value : null;
}
