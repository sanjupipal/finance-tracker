import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Amount } from './Amount';
import { EmptyState } from './Feedback';

export interface BarListItem {
  id: string;
  label: string;
  value: number;
  /** Where the row drills down to. */
  to?: string;
}

const TOP = 5;

/** Ranked horizontal bars: top five plus "Other" (spec C5). Every row is real text. */
export function BarList({
  items,
  scope,
  label,
  limit = TOP,
}: {
  items: readonly BarListItem[];
  scope: string;
  label: string;
  /** Rows listed before the rest are grouped. Series colours stop at five. */
  limit?: number;
}) {
  const ranked = items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  if (ranked.length === 0) return <EmptyState message={`No spending recorded for ${scope}`} />;

  // Presentation grouping only, summed in paise so that it cannot drift.
  const paise = (list: readonly BarListItem[]) => list.reduce((sum, item) => sum + Math.round(item.value * 100), 0);
  const total = paise(ranked);
  const rest = ranked.slice(limit);
  const rows = ranked
    .slice(0, limit)
    .map((item, index) => ({ ...item, series: index < TOP ? `series-${index + 1}` : 'series-other' }));
  if (rest.length) rows.push({ id: 'other', label: 'Other', value: paise(rest) / 100, to: undefined, series: 'series-other' });
  const max = Math.max(...rows.map((row) => row.value));

  return (
    <ul className="bar-list" aria-label={label}>
      {rows.map((row) => (
        <li key={row.id}>
          <span className="bar-list-label" title={row.label}>
            {row.to ? <Link to={row.to}>{row.label}</Link> : row.label}
          </span>
          <span className="bar-list-track" aria-hidden="true">
            <span className={`bar-list-fill ${row.series}`} style={{ '--pct': `${(row.value / max) * 100}%` } as CSSProperties} />
          </span>
          <span className="bar-list-value">
            <Amount value={row.value} />
            <span className="bar-list-share">{Math.round((Math.round(row.value * 100) / total) * 100)}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
