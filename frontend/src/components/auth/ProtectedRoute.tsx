import type { ReactNode } from 'react';
import { ForbiddenPage } from '../../features/auth/ForbiddenPage';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, type UserRole } from '../../context/AuthContext';
import { LoadingState } from '../common/ui';

/**
 * Usability layer only: the backend enforces every permission. This guard keeps protected
 * screens from rendering before the session is known, and sends visitors to /login.
 */
export function ProtectedRoute({ children, role }: { children: ReactNode; role?: UserRole }) {
  const { status, user, sessionExpired } = useAuth();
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
  if (role && user.role !== role) {
    return <ForbiddenPage />;
  }
  return <>{children}</>;
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === 'loading') {
    return <LoadingState label="Checking your session..." />;
  }
  if (status === 'authenticated') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
