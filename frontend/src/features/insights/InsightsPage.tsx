import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import { dashboardKeys, getForecast, getInsights, getRunway, loadDashboardOverview } from '../../services/api/dashboard';
import { getBriefing } from '../../services/api/subscriptions';
import { listPersons } from '../../services/api/transactions';
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageTitle } from '../../components/common/ui';
import { BarList } from '../../components/ui/BarList';
import { MetricCard } from '../../components/ui/MetricCard';
import { PeriodSelector, ScopeChip, type PeriodType, type PeriodValue } from '../../components/ui/PeriodSelector';
import { labelFor } from '../../components/ui/StatusPill';
import { TrendChart } from '../../components/ui/TrendChart';
import { describePeriod, periodLabel } from '../dashboard/periodText';
import { formatAmount } from '../../lib/format/amount';
import { monthName } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';
import { NAV_ITEMS, matchNav } from '../../security/route-permissions';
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
  const previousSpend = `${period.previous === 'previous period' ? 'Previous period' : period.previous} total ${formatAmount(ov.previousSummary.expense)}`;
  // A period still in progress is not compared with a complete one: no difference and no warning tone.
  const comparable = !period.partial && ov.previousSummary.expense > 0;
  const member =
    personId === 'ALL'
      ? 'Household'
      : personId === 'SHARED'
        ? 'Shared only'
        : (personsQuery.data?.find((person) => person.id === personId)?.name ?? 'One member');
  const periodChip = `${periodLabel(ov.period)}${period.partial ? ' so far' : ''} · ${member}`;
  // The forecast and runway requests take the current month only: the server ignores the period and
  // member chosen above and reads all of the signed-in account's records.
  const thisMonth = `${monthName(Number(currentMonth.slice(5)) - 1)} ${currentMonth.slice(0, 4)} · all members`;
  const ledger = canAccessPath('/transactions');
  const person = personId === 'ALL' ? '' : `&person=${encodeURIComponent(personId)}`;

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
        <MetricCard
          label="Spending"
          scope={periodChip}
          value={ov.summary.expense}
          tone={comparable && ov.expenseDeltaPct > 15 ? 'warning' : undefined}
          context={
            comparable
              ? `${formatAmount(Math.abs(ov.expenseDelta), { kind: ov.expenseDelta >= 0 ? 'inflow' : 'outflow' })} vs ${period.previous}`
              : previousSpend
          }
        />
        <MetricCard
          label="Savings rate"
          scope={periodChip}
          display={`${Number(ov.summary.savingsRate).toFixed(1)}%`}
          tone={ov.summary.savings < 0 ? 'negative' : 'positive'}
          context={`Net savings ${formatAmount(ov.summary.savings)}`}
        />
        <MetricCard
          label="Month-end forecast"
          scope={thisMonth}
          value={forecast?.projectedExpense ?? null}
          context={
            forecast
              ? `Day ${forecast.daysElapsed} of ${forecast.totalDays} · estimated savings ${formatAmount(forecast.projectedSavings)}`
              : undefined
          }
          unavailableReason="Unavailable"
        />
        <MetricCard
          label="Cash runway"
          scope={thisMonth}
          display={runway ? `${runway.runwayMonths.toFixed(1)} months` : '\u2014'}
          context={runway ? `${formatAmount(runway.liquidAssets)} in liquid cash` : 'Unavailable'}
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

      <div className="two-col insights-columns">
        <Card className="stack-md">
          <div className="section-heading">
            <h2>Things to check ({insights.length})</h2>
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
                  <div className="insight-text">{ins.description}</div>
                  <div className="inline-actions">
                    {ins.supportingTransactionIds.length > 0 && ledger ? (
                      <Link
                        to={`/transactions?ids=${encodeURIComponent(ins.supportingTransactionIds.join(','))}`}
                        className="btn btn-secondary"
                      >
                        {ins.supportingTransactionIds.length === 1
                          ? 'View 1 transaction'
                          : `View ${ins.supportingTransactionIds.length} transactions`}
                      </Link>
                    ) : null}
                    {ins.actionRoute && canAccessPath(ins.actionRoute) ? (
                      <Link to={ins.actionRoute} className="btn btn-secondary">
                        Open {destinationName(ins.actionRoute)}
                      </Link>
                    ) : null}
                    {canAsk ? (
                      <button
                        type="button"
                        className="btn btn-quiet"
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
            <h2>Spending by category</h2>
            <ScopeChip>{periodChip}</ScopeChip>
          </div>
          {/* Every category is listed here, so each one keeps its link to the ledger. */}
          <BarList
            label="Spending by category"
            scope={periodChip}
            limit={Infinity}
            items={ov.breakdown.map((row) => ({
              id: row.category_id,
              label: row.category_name || row.category_id,
              value: Number(row.total) || 0,
              to: ledger
                ? `/transactions?category=${encodeURIComponent(row.category_id)}&from=${ov.period.startDate}&to=${ov.period.endDate}${person}`
                : undefined,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}

/** The navigation label of an in-app route, so a link says where it goes. */
function destinationName(route: string): string {
  const [path = '', query = ''] = route.split('?');
  const match = matchNav(path, query);
  return NAV_ITEMS.find((item) => item.id === match)?.label ?? 'page';
}
