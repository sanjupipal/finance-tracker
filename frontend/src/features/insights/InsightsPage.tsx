import { useEffect, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import { dashboardKeys, getForecast, getInsights, getRunway, loadDashboardOverview } from '../../services/api/dashboard';
import { getBriefing } from '../../services/api/subscriptions';
import { listPersons } from '../../services/api/transactions';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  FinancialSummaryCard,
  LoadingState,
  PageTitle,
} from '../../components/common/ui';
import { PeriodSelector, type PeriodType, type PeriodValue } from '../../components/ui/PeriodSelector';
import { labelFor } from '../../components/ui/StatusPill';
import { TrendChart } from '../../components/ui/TrendChart';
import { describePeriod, periodLabel } from '../dashboard/periodText';
import { monthName } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';
import { formatINR } from '../../utils/format';
import { useAuthorization } from '../../security/useAuthorization';

export function InsightsPage() {
  const { can, canAccessPath } = useAuthorization();
  const canAsk = can('assistant.access');
  const { setUiContext, openAssistantWithPrompt } = useAssistant();
  const [searchParams, setSearchParams] = useSearchParams();
  const periodType = searchParams.get('period') || 'MONTH';
  const personId = searchParams.get('person') || 'ALL';
  const fromDate = searchParams.get('from') || '';
  const toDate = searchParams.get('to') || '';
  const currentMonth = localDateISO().slice(0, 7);

  useEffect(() => {
    setUiContext({
      personId: personId === 'ALL' ? undefined : personId,
      periodType,
      yearMonth: periodType === 'MONTH' ? currentMonth : undefined,
      fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
      toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
      sourceRoute: '/insights',
    });
  }, [personId, periodType, currentMonth, fromDate, toDate, setUiContext]);

  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons, enabled: can('reference.view') });
  const overviewParams = {
    periodType,
    fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
    toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
    personId: personId === 'ALL' ? undefined : personId,
  };
  const overviewQuery = useQuery({
    queryKey: dashboardKeys.overview(overviewParams),
    queryFn: () => loadDashboardOverview(overviewParams),
  });
  const insightsQuery = useQuery({
    queryKey: ['insights', periodType, fromDate, toDate, personId],
    queryFn: () =>
      getInsights({
        periodType,
        fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
        toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
        personId: personId === 'ALL' ? undefined : personId,
      }),
  });
  const briefingQuery = useQuery({ queryKey: ['briefing', currentMonth], queryFn: () => getBriefing(currentMonth), enabled: canAsk });
  // The briefing is assistant-only; every role may read the same runway figures from the dashboard API.
  const runwayQuery = useQuery({
    queryKey: ['runway', currentMonth],
    queryFn: () => getRunway(currentMonth),
    enabled: can('dashboard.view') && !canAsk,
  });
  const forecastQuery = useQuery({ queryKey: ['forecast', currentMonth], queryFn: () => getForecast(currentMonth) });

  const setPeriod = (next: PeriodValue) => {
    const p = new URLSearchParams(searchParams);
    p.set('period', next.periodType);
    for (const [key, value] of [['from', next.fromDate], ['to', next.toDate]] as const) {
      if (value) p.set(key, value);
      else p.delete(key);
    }
    setSearchParams(p, { replace: true });
  };
  const setMember = (id: string) => {
    const p = new URLSearchParams(searchParams);
    p.set('person', id);
    setSearchParams(p, { replace: true });
  };

  // The heading stays through loading and failure, so the page always has its name.
  const heading = (
    <PageTitle
      title="Insights"
      description="How your spending compares with earlier periods, anything unusual, and how long your cash would last. Each insight links to its transactions."
    />
  );
  if (overviewQuery.isLoading || insightsQuery.isLoading) {
    return (
      <div className="stack-lg">
        {heading}
        <LoadingState label="Analyzing spending patterns & anomalies..." />
      </div>
    );
  }
  if (overviewQuery.isError || !overviewQuery.data || insightsQuery.isError || !insightsQuery.data) {
    return (
      <div className="stack-lg">
        {heading}
        <ErrorState
          message="Unable to load financial insights."
          onRetry={() => { void overviewQuery.refetch(); void insightsQuery.refetch(); }}
        />
      </div>
    );
  }

  const ov = overviewQuery.data;
  const insights = insightsQuery.data;
  const briefing = canAsk ? briefingQuery.data : undefined;
  const runway = briefing?.runway ?? (canAsk ? undefined : runwayQuery.data);
  const forecast = forecastQuery.data;
  const period = describePeriod(ov.period);
  const previousSpend = `${period.previous === 'previous period' ? 'Previous period' : period.previous} total ${formatINR(ov.previousSummary.expense)}`;
  // A period still in progress is not compared with a complete one: no difference and no warning tone.
  const comparable = !period.partial && ov.previousSummary.expense > 0;
  const maxCat = Math.max(1, ...ov.breakdown.map((b) => Number(b.total) || 0));
  // The forecast and runway requests take the current month only: the server ignores the period and
  // member chosen above and reads all of the signed-in account's records.
  const thisMonth = `${monthName(Number(currentMonth.slice(5)) - 1)} ${currentMonth.slice(0, 4)}, all members`;

  return (
    <div className="stack-lg">
      {heading}

      <PeriodSelector
        value={{ periodType: periodType as PeriodType, fromDate, toDate }}
        onChange={setPeriod}
        members={personsQuery.data}
        memberId={personId}
        onMemberChange={setMember}
      />

      <div className="stat-grid">
        <FinancialSummaryCard
          eyebrow={`Period Spend (${periodLabel(ov.period)}${period.partial ? ', so far' : ''})`}
          value={formatINR(ov.summary.expense)}
          subtitle={
            comparable
              ? `${ov.expenseDelta >= 0 ? '+' : '-'}${formatINR(Math.abs(ov.expenseDelta))} vs ${period.previous}`
              : previousSpend
          }
          tone={comparable && ov.expenseDeltaPct > 15 ? 'warning' : 'default'}
        />
        <FinancialSummaryCard
          eyebrow="Savings Rate"
          value={`${Number(ov.summary.savingsRate).toFixed(1)}%`}
          subtitle={`Net savings: ${formatINR(ov.summary.savings)}`}
          tone={ov.summary.savings < 0 ? 'danger' : 'positive'}
        />
        <FinancialSummaryCard
          eyebrow={`Month-End Pace Forecast (${thisMonth})`}
          value={forecast ? formatINR(forecast.projectedExpense) : '—'}
          subtitle={forecast ? `Day ${forecast.daysElapsed}/${forecast.totalDays} · Est. savings ${formatINR(forecast.projectedSavings)}` : 'Unavailable'}
        />
        <FinancialSummaryCard
          eyebrow={`Liquid Runway (${thisMonth})`}
          value={runway ? `${runway.runwayMonths.toFixed(1)} mo` : '—'}
          subtitle={runway ? `${formatINR(runway.liquidAssets)} liquid cash reserves` : 'Unavailable'}
        />
      </div>

      <Card className="insights-trend">
        <div className="section-heading">
          <h2>Income and spending</h2>
          <span>Last 6 months</span>
        </div>
        {ov.trend.some((point) => point.income || point.expense) ? (
          <TrendChart data={ov.trend} />
        ) : (
          <EmptyState message="No trend history yet." />
        )}
      </Card>

      <div className="two-col">
        <Card className="stack-md">
          <div className="section-heading">
            <h2>Actionable Insights ({insights.length})</h2>
            <span>Click to inspect transactions</span>
          </div>
          {insights.length ? (
            <div className="stack-sm">
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  className={`insight-card ${ins.severity === 'CRITICAL' ? 'critical' : ins.severity === 'WARNING' ? 'warning' : ''}`}
                >
                  <div className="flex-between">
                    <strong>{ins.title}</strong>
                    <Badge>{labelFor(ins.kind)}</Badge>
                  </div>
                  <div className="muted" style={{ color: 'var(--ink-secondary)' }}>{ins.description}</div>
                  <div className="inline-actions">
                    {ins.supportingTransactionIds.length > 0 && canAccessPath('/transactions') ? (
                      <Link
                        to={`/transactions?ids=${encodeURIComponent(ins.supportingTransactionIds.join(','))}`}
                        className="cite-pill"
                      >
                        View {ins.supportingTransactionIds.length} Supporting Transaction(s) →
                      </Link>
                    ) : null}
                    {ins.actionRoute && canAccessPath(ins.actionRoute) ? (
                      <Link to={ins.actionRoute} className="cite-pill">Open Destination →</Link>
                    ) : null}
                    {canAsk ? (
                      <button
                        type="button"
                        className="cite-pill"
                        onClick={() =>
                          openAssistantWithPrompt(`Analyze this insight: ${ins.title}. ${ins.description}`, {
                            personId: personId === 'ALL' ? undefined : personId,
                            periodType,
                            yearMonth: periodType === 'MONTH' ? currentMonth : undefined,
                            fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
                            toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
                            categoryId: ins.categoryId || undefined,
                          })
                        }
                      >
                        Ask AI
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No spending anomalies, spikes, or budget overruns detected for this period." />
          )}
        </Card>

        <Card className="stack-md">
          <div className="section-heading">
            <h2>Top Spending Categories</h2>
            <span>{periodLabel(ov.period)}</span>
          </div>
          {ov.breakdown.length ? (
            <div className="bars tabular">
              {ov.breakdown.map((row) => (
                <CategoryRow
                  key={row.category_id}
                  to={`/transactions?category=${encodeURIComponent(row.category_id)}&from=${ov.period.startDate}&to=${ov.period.endDate}${personId !== 'ALL' ? `&person=${encodeURIComponent(personId)}` : ''}`}
                  allowed={canAccessPath('/transactions')}
                >
                  <span>{row.category_name || row.category_id}</span>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${((Number(row.total) || 0) / maxCat) * 100}%` }} />
                  </div>
                  <strong>{formatINR(Number(row.total))}</strong>
                </CategoryRow>
              ))}
            </div>
          ) : (
            <EmptyState message="No categorized expenses in this period." />
          )}
        </Card>
      </div>
    </div>
  );
}

function CategoryRow({ to, allowed, children }: { to: string; allowed: boolean; children: ReactNode }) {
  return allowed ? (
    <Link to={to} className="bar-row">{children}</Link>
  ) : (
    <div className="bar-row">{children}</div>
  );
}
