import { Link } from 'react-router-dom';
import { Card } from '../../components/common/ui';

/** Shown when a signed-in user opens a screen their role cannot use. The backend enforces the same rule. */
export function ForbiddenPage() {
  return (
    <section className="auth-page" aria-labelledby="forbidden-title">
      <Card className="auth-card">
        <h1 id="forbidden-title" className="card-title">Access denied (403)</h1>
        <p className="card-sub">Your account does not have permission to view this page.</p>
        <Link to="/" className="btn btn-primary">Back to overview</Link>
      </Card>
    </section>
  );
}
