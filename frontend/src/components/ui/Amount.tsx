import { formatAmount, type AmountOptions } from '../../lib/format/amount';

/** A money figure. Formats only; it never computes totals. */
export function Amount({
  value,
  kind,
  precision,
  compact,
  tone,
  className = '',
}: AmountOptions & {
  value: number | null | undefined;
  /** Overrides the colour, e.g. a safe-to-spend deficit. */
  tone?: 'positive' | 'negative';
  className?: string;
}) {
  const colour = tone ? `text-${tone}` : kind ? `amount-${kind}` : '';
  return (
    <span className={['num', colour, className].filter(Boolean).join(' ')}>
      {formatAmount(value, { kind, precision, compact })}
    </span>
  );
}
