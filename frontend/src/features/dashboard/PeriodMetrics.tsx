import { MetricCard } from '../../components/ui/MetricCard';
import { formatAmount } from '../../lib/format/amount';
import type { DashboardOverview } from '../../types/domain';
import { describePeriod } from './periodText';
import type { WidgetQuery } from './WidgetCard';

export function PeriodMetrics({ overview, scope }: { overview: WidgetQuery<DashboardOverview>; scope: string }) {
  const data = overview.data;
  const state = {
    loading: !data && !overview.isError,
    error: !data && overview.isError,
    onRetry: () => void overview.refetch(),
  };
  const period = data ? describePeriod(data.period) : undefined;
  const chip = period ? `${period.short}${period.partial ? ' so far' : ''} · ${scope}` : undefined;
  const previous = data?.previousSummary.expense ?? 0;
  const comparable = Boolean(period && !period.partial && previous > 0);

  return (
    <>
      <MetricCard {...state} label="Income" value={data?.summary.income} scope={chip} context="Transfers excluded" />
      <MetricCard
        {...state}
        label="Spending"
        value={data?.summary.expense}
        scope={chip}
        delta={
          comparable && data && period
            ? { pct: data.expenseDeltaPct, versus: period.previous, complete: true, goodWhen: 'down' }
            : undefined
        }
        context={
          period
            ? `${period.previous === 'previous period' ? 'Previous period' : period.previous} total ${formatAmount(previous)}`
            : undefined
        }
      />
    </>
  );
}
