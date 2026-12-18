import type { ReactNode } from 'react';
import { Button } from './Button';
import { CheckIcon, WarningIcon } from './icons';

export function InlineAlert({
  variant = 'info',
  children,
  action,
  assertive = false,
}: {
  variant?: 'info' | 'warning' | 'error' | 'success';
  children: ReactNode;
  action?: ReactNode;
  /** Only for an error the user's own action has just caused. */
  assertive?: boolean;
}) {
  const Icon = variant === 'success' ? CheckIcon : WarningIcon;
  return (
    <div className={`inline-alert inline-alert-${variant}`} role={assertive ? 'alert' : 'status'}>
      <Icon />
      <div className="inline-alert-text">{children}</div>
      {action}
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skeleton-stack" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="skeleton" aria-hidden="true" />
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="stack-lg">
      <div className="card"><Skeleton rows={2} /></div>
      <div className="card"><Skeleton rows={5} /></div>
    </div>
  );
}

/** One widget failed; the rest of the page keeps working (spec E4). */
export function WidgetError({ what, onRetry }: { what: string; onRetry?: () => void }) {
  return (
    <div className="widget-error" role="status">
      <strong>Couldn&apos;t load {what}.</strong>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  message,
  title,
  action,
  variant = 'new',
  onClearFilters,
}: {
  message: string;
  title?: string;
  action?: ReactNode;
  /** `filtered` states the filter and offers to clear it. */
  variant?: 'new' | 'filtered';
  onClearFilters?: () => void;
}) {
  return (
    <div className="empty-state">
      {title ? <span className="empty-state-title">{title}</span> : null}
      <span>{message}</span>
      {action ? <div>{action}</div> : null}
      {variant === 'filtered' && onClearFilters ? (
        <Button variant="secondary" onClick={onClearFilters}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="state-panel" role="status" aria-live="polite">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({
  message = 'Unable to load this page.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="state-panel error-state" role="alert">
      <strong>{message}</strong>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}
