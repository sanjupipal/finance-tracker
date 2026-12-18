import { Component, Suspense, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { PageSkeleton } from '../ui/Feedback';

interface BoundaryProps {
  /** A new value (the user navigated) clears the error. */
  resetKey: string;
  children: ReactNode;
}

/** Keeps a crashing page, or a lazy chunk that fails to load, from taking the shell down with it. */
class ErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: BoundaryProps) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="state-panel error-state" role="alert">
        <h1 className="card-title">Unable to load this page.</h1>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </div>
    );
  }
}

export function PageBoundary({ resetKey, children }: BoundaryProps) {
  return (
    <ErrorBoundary resetKey={resetKey}>
      <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
    </ErrorBoundary>
  );
}
