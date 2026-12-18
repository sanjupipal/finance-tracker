import type { ReactNode } from 'react';
import { Card } from '../../components/common/ui';

/** Signed-out pages: the brand above one centred card (COMPONENT_SPECIFICATION G). */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-column">
        <p className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">₹</span>
          <span>
            FinanceTracker<span className="auth-brand-suffix">.AI</span>
          </span>
        </p>
        <Card className="auth-card">{children}</Card>
      </div>
    </main>
  );
}
