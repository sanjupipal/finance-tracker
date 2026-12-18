import type { ReactNode } from 'react';
import { ForbiddenPage } from '../../features/auth/ForbiddenPage';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { canAccessPath } from '../../security/route-permissions';
import type { Requirement } from '../../security/permissions';
import type { Role } from '../../security/roles';
import { useAuthorization } from '../../security/useAuthorization';
import { LoadingState } from '../common/ui';

interface ProtectedRouteProps {
  children: ReactNode;
  /** Capability the route needs. Prefer this over `role`. */
  requirement?: Requirement;
  /** Restrict to specific role(s) when the screen is genuinely role-shaped. */
  role?: Role | readonly Role[];
}

/**
 * Usability layer only: the backend enforces every permission. This guard keeps protected
 * screens from rendering before the session is known, sends signed-out visitors to /login
 * (remembering where they were headed), and shows Access Denied in place for signed-in users
 * who lack the capability.
 */
export function ProtectedRoute({ children, requirement, role }: ProtectedRouteProps) {
  const { status, user, sessionExpired } = useAuth();
  const authorization = useAuthorization();
  const location = useLocation();

  if (status === 'loading') {
    return <LoadingState label="Checking your session..." />;
  }
  if (status !== 'authenticated' || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search, expired: sessionExpired }}
      />
    );
  }
  // A role the frontend does not recognise holds no permissions anywhere, including bare protected routes.
  if (authorization.role === null) {
    return <ForbiddenPage />;
  }
  if (!authorization.meets(requirement) || (role !== undefined && !authorization.hasRole(role))) {
    return <ForbiddenPage />;
  }
  return <>{children}</>;
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return <LoadingState label="Checking your session..." />;
  }
  if (status === 'authenticated') {
    // Signing in flips the session before the login page can navigate, so honour the remembered
    // destination here — but only if this user's role may open it; otherwise land on the overview.
    const from = (location.state as { from?: unknown } | null)?.from;
    const target =
      typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && canAccessPath(user?.role, from)
        ? from
        : '/';
    return <Navigate to={target} replace />;
  }
  return <>{children}</>;
}
