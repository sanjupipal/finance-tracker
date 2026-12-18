import type { CSSProperties } from 'react';
import { formatAmount } from '../../lib/format/amount';
import { budgetTone } from './budgetTone';

/** A spent-against-limit meter (spec C6). */
export function Meter({
  value,
  max,
  percentage,
  label,
}: {
  value: number;
  max: number;
  /** The backend's figure, when it sends one. */
  percentage?: number;
  label: string;
}) {
  const pct = percentage ?? (max > 0 ? (value / max) * 100 : value > 0 ? 100 : 0);
  const summary = `${formatAmount(value)} of ${formatAmount(max)}`;
  const over = value - max;
  return (
    <div className="meter-block">
      <div
        className="meter"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(Math.max(pct, 0), 100))}
        aria-valuetext={`${summary}, ${Math.round(pct)}%`}
      >
        <span
          className={`meter-fill ${budgetTone(pct)}`}
          style={{ '--pct': `${Math.min(Math.max(pct, 0), 100)}%` } as CSSProperties}
        />
      </div>
      <div className="meter-caption num">
        <span>{summary}</span>
        {over > 0 ? <span className="meter-over">Over by {formatAmount(over)}</span> : null}
      </div>
    </div>
  );
}
