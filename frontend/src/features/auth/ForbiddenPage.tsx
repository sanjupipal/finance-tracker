import { Link } from 'react-router-dom';
import { Card } from '../../components/common/ui';
import { FORBIDDEN_TITLE } from '../../components/layout/pageName';
import { firstAccessiblePath } from '../../security/route-permissions';
import { useAuthorization } from '../../security/useAuthorization';

const ROLE_LABELS = { ADMIN: 'Administrator', USER: 'Member' } as const;

/**
 * Shown when a signed-in user opens a screen their role cannot use (HTTP 403 semantics), as
 * opposed to a missing session (401), which redirects to /login. The backend enforces the same
 * rule; this page only explains it. It renders in place, so it never redirects in a loop.
 */
export function ForbiddenPage() {
  const { role, canAccessPath } = useAuthorization();
  const home = canAccessPath('/') ? '/' : firstAccessiblePath(role);

  return (
    <section className="auth-page auth-page-inline" aria-labelledby="forbidden-title">
      <Card className="auth-card">
        <h1 id="forbidden-title" className="card-title">{FORBIDDEN_TITLE}</h1>
        <p className="card-sub-text">Your account does not have permission to view this page.</p>
        {role ? (
          <p className="muted" data-testid="forbidden-role">
            Signed in as: {ROLE_LABELS[role]}
          </p>
        ) : null}
        {home ? (
          <Link to={home} className="btn btn-primary">Back to overview</Link>
        ) : null}
      </Card>
    </section>
  );
}
