import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { formatAmount } from '../../lib/format/amount';
import { monthName } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';

export interface TrendPoint {
  /** `YYYY-MM` */
  yearMonth: string;
  income: number;
  expense: number;
}

const HEIGHT = 240;
const LEFT = 56;
const TOP = 8;
const BOTTOM = 40;

/** Round up to 1, 2, 2.5 or 5 times a power of ten, for readable axis labels. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return power * ([1, 2, 2.5, 5, 10].find((step) => step * power >= value) ?? 10);
}

/** Income and spending per month (spec C5a). The same data is available as a hidden table. */
export function TrendChart({
  data,
  currentMonth = localDateISO().slice(0, 7),
}: {
  data: readonly TrendPoint[];
  /** The month still in progress: hatched and labelled "so far". */
  currentMonth?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [tabStop, setTabStop] = useState(0);
  const [width, setWidth] = useState(600);
  const container = useRef<HTMLElement>(null);
  const hatchId = useId();

  // Drawing at the real width keeps axis text at 12 px instead of scaling it down on phones.
  useEffect(() => {
    const node = container.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const max = niceMax(Math.max(0, ...data.flatMap((point) => [point.income, point.expense])));
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const slot = (width - LEFT) / Math.max(data.length, 1);
  const bar = Math.min(28, slot / 3);
  const y = (value: number) => TOP + plotHeight - (Math.max(value, 0) / max) * plotHeight;

  const describe = (point: TrendPoint) => {
    const [year, month] = point.yearMonth.split('-').map(Number);
    const partial = point.yearMonth === currentMonth ? ' (so far)' : '';
    return `${monthName(month - 1)} ${year}${partial}: income ${formatAmount(point.income)}, spending ${formatAmount(point.expense)}`;
  };

  const onKeyDown = (event: KeyboardEvent<SVGGElement>, index: number) => {
    const last = data.length - 1;
    const next =
      event.key === 'ArrowRight' ? Math.min(index + 1, last)
      : event.key === 'ArrowLeft' ? Math.max(index - 1, 0)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    setTabStop(next);
    event.currentTarget.parentElement?.querySelectorAll<SVGGElement>('.trend-column')[next]?.focus();
  };

  return (
    <figure className="trend-chart" ref={container}>
      <ul className="trend-legend">
        <li><span className="trend-swatch series-1" aria-hidden="true" />Income</li>
        <li><span className="trend-swatch series-2" aria-hidden="true" />Spending</li>
      </ul>
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="group" aria-label="Income and spending by month">
        <defs>
          <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line className="trend-hatch" x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>
        <g aria-hidden="true">
          {[0, 0.25, 0.5, 0.75, 1].map((step) => (
            <g key={step}>
              <line className="trend-grid" x1={LEFT} x2={width} y1={y(max * step)} y2={y(max * step)} />
              <text x={LEFT - 8} y={y(max * step) + 4} textAnchor="end">
                {formatAmount(max * step, { compact: true })}
              </text>
            </g>
          ))}
        </g>
        {data.map((point, index) => {
          const centre = LEFT + slot * index + slot / 2;
          const partial = point.yearMonth === currentMonth;
          const bars = [
            { x: centre - bar - 1, value: point.income, series: 'series-1' },
            { x: centre + 1, value: point.expense, series: 'series-2' },
          ];
          return (
            <g
              key={point.yearMonth}
              className="trend-column"
              role="img"
              aria-label={describe(point)}
              tabIndex={index === Math.min(tabStop, data.length - 1) ? 0 : -1}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <rect className="trend-hit" x={LEFT + slot * index} y={TOP} width={slot} height={plotHeight} />
              {bars.map(({ x, value, series }) => (
                <g key={series}>
                  <rect className={series} x={x} y={y(value)} width={bar} height={TOP + plotHeight - y(value)} />
                  {partial ? <rect fill={`url(#${hatchId})`} x={x} y={y(value)} width={bar} height={TOP + plotHeight - y(value)} /> : null}
                </g>
              ))}
              <text x={centre} y={HEIGHT - 22} textAnchor="middle">
                {monthName(Number(point.yearMonth.slice(5, 7)) - 1)}
              </text>
              {partial ? (
                <text x={centre} y={HEIGHT - 6} textAnchor="middle">
                  so far
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="trend-tooltip" aria-hidden="true">
        {active !== null && data[active] ? describe(data[active]) : ''}
      </div>
      {/* A table ignores a 1px width, so the wrapper does the hiding. */}
      <div className="sr-only">
        <table>
          <caption>Income and spending by month</caption>
          <thead>
            <tr><th scope="col">Month</th><th scope="col">Income</th><th scope="col">Spending</th></tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.yearMonth}>
                <th scope="row">{point.yearMonth === currentMonth ? `${point.yearMonth} (so far)` : point.yearMonth}</th>
                <td>{formatAmount(point.income)}</td>
                <td>{formatAmount(point.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
