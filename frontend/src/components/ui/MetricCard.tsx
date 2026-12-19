import type { ReactNode } from 'react';
import type { AmountPrecision } from '../../lib/format/amount';
import { Amount } from './Amount';
import { Card } from './Card';
import { Skeleton, WidgetError } from './Feedback';
import { ScopeChip } from './PeriodSelector';

export interface MetricDelta {
  /** Percentage change supplied by the backend. */
  pct: number;
  /** e.g. "Nov" */
  versus: string;
  /** Deltas are shown only when both periods are complete (no partial-vs-full comparison). */
  complete: boolean;
  goodWhen: 'up' | 'down';
}

export function MetricCard({
  label,
  value,
  display,
  tone,
  precision,
  context,
  scope,
  delta,
  unavailableReason,
  loading = false,
  error = false,
  onRetry,
}: {
  label: string;
  /** A money figure. */
  value?: number | null;
  /** A figure that is not money (a count, a rate, a duration), already formatted. */
  display?: ReactNode;
  tone?: 'positive' | 'negative' | 'warning';
  precision?: AmountPrecision;
  /** One neutral line, e.g. "Nov total ₹19,035". */
  context?: ReactNode;
  scope?: string;
  delta?: MetricDelta;
  /** Shown with "—" when there is no value. */
  unavailableReason?: string;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  const shownDelta = delta?.complete ? delta : undefined;
  const missing = display === undefined && (value === null || value === undefined);
  const better = shownDelta && shownDelta.pct !== 0 && shownDelta.pct > 0 === (shownDelta.goodWhen === 'up');
  return (
    <Card className="metric-card">
      <div className="metric-head">
        <h2 className="metric-label">{label}</h2>
        {scope ? <ScopeChip>{scope}</ScopeChip> : null}
      </div>
      {loading ? (
        <Skeleton rows={2} />
      ) : error ? (
        <WidgetError what={label.toLowerCase()} onRetry={onRetry} />
      ) : (
        <>
          <div className={tone ? `metric-value text-${tone}` : 'metric-value'}>
            {display ?? <Amount value={value} precision={precision} />}
          </div>
          {missing ? (
            <div className="metric-context">{unavailableReason}</div>
          ) : shownDelta ? (
            <div className={`metric-context metric-delta ${better ? 'positive' : 'neutral'}`}>
              {shownDelta.pct > 0 ? '↑ ' : shownDelta.pct < 0 ? '↓ ' : ''}
              {Math.abs(shownDelta.pct).toFixed(1)}% vs {shownDelta.versus}
            </div>
          ) : context ? (
            <div className="metric-context">{context}</div>
          ) : null}
        </>
      )}
    </Card>
  );
}
