import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../services/http/client';
import { canAccessPath } from '../../security/route-permissions';
import { Button, Card } from '../../components/common/ui';
import { FormField, Input } from '../../components/common/FormInput';

interface LocationState {
  from?: string;
  expired?: boolean;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return 'Too many failed attempts. Please wait a few minutes and try again.';
    if (error.status === 401) return 'Invalid email or password.';
    if (error.status === 400) return 'Enter a valid email and password.';
  }
  return 'Unable to sign in right now. Please try again.';
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = location.state as LocationState | null;
  const from = routeState?.from || '/';
  const expired = Boolean(routeState?.expired);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      // The auth state has only just changed, so evaluate against the role the server returned.
      // A remembered destination this role cannot open falls back to the overview.
      const target = from.startsWith('/') && !from.startsWith('//') && canAccessPath(user.role, from) ? from : '/';
      navigate(target, { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <Card className="auth-card">
        <h1 className="card-title">Sign in to Finance Tracker</h1>
        {expired ? (
          <p className="card-sub" role="status">Your session has expired. Please sign in again.</p>
        ) : null}
        <form onSubmit={handleSubmit} noValidate aria-describedby={error ? 'login-error' : undefined}>
          <FormField label="Email">
            <Input
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>
          <FormField label="Password">
            <Input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
          {error ? (
            <p id="login-error" className="field-error" role="alert">{error}</p>
          ) : null}
          <Button type="submit" variant="primary" disabled={submitting || !email || !password}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
        <p className="card-sub">
          New here? <Link to="/register">Create an account</Link>
        </p>
      </Card>
    </main>
  );
}
