import { useId, type ReactNode } from 'react';
import { Skeleton, WidgetError } from '../../components/ui/Feedback';
import { ScopeChip } from '../../components/ui/PeriodSelector';

/** What a widget needs from its query to load and fail on its own (spec E4). */
export interface WidgetQuery<T> {
  data: T | undefined;
  isError: boolean;
  refetch: () => unknown;
}

export function WidgetCard({
  title,
  scope,
  area,
  className = '',
  children,
}: {
  title: string;
  scope?: string;
  /** Grid area of the dashboard layout. */
  area: string;
  className?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section className={`card dash-card ${className}`.trim()} data-area={area} aria-labelledby={headingId}>
      <div className="dash-card-head">
        <h2 id={headingId}>{title}</h2>
        {scope ? <ScopeChip>{scope}</ScopeChip> : null}
      </div>
      {children}
    </section>
  );
}

/** Skeleton, then retry, then the content. Stale data stays on screen if a refetch fails. */
export function WidgetBody<T>({
  query,
  what,
  rows = 3,
  children,
}: {
  query: WidgetQuery<T>;
  what: string;
  rows?: number;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) return <WidgetError what={what} onRetry={() => void query.refetch()} />;
  return <Skeleton rows={rows} />;
}
