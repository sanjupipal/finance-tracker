import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import { getForecast, getInsights, loadDashboardOverview } from '../../services/api/dashboard';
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
import { Input, Select } from '../../components/common/FormInput';
import { formatINR } from '../../utils/format';

const PERIODS = [
  ['MONTH', 'Month'],
  ['QUARTER', 'Quarter'],
  ['FY', 'Financial Year'],
  ['CUSTOM', 'Custom'],
] as const;

export function InsightsPage() {
  const { isAdmin } = useAuth();
  const { setUiContext, openAssistantWithPrompt } = useAssistant();
  const [searchParams, setSearchParams] = useSearchParams();
  const periodType = searchParams.get('period') || 'MONTH';
  const personId = searchParams.get('person') || 'ALL';
  const fromDate = searchParams.get('from') || '';
  const toDate = searchParams.get('to') || '';
  const currentMonth = new Date().toISOString().slice(0, 7);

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

  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons });
  const overviewQuery = useQuery({
    queryKey: ['dashboard', 'overview', periodType, '', fromDate, toDate, personId],
    queryFn: () =>
      loadDashboardOverview({
        periodType,
        fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
        toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
        personId: personId === 'ALL' ? undefined : personId,
      }),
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
  const briefingQuery = useQuery({ queryKey: ['briefing', currentMonth], queryFn: () => getBriefing(currentMonth), enabled: isAdmin });
  const forecastQuery = useQuery({ queryKey: ['forecast', currentMonth], queryFn: () => getForecast(currentMonth) });

  const setFilter = (next: Record<string, string>) => {
    const p = new URLSearchParams(searchParams);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setSearchParams(p, { replace: true });
  };

  if (overviewQuery.isLoading || insightsQuery.isLoading) {
    return <LoadingState label="Analyzing spending patterns & anomalies..." />;
  }
  if (overviewQuery.isError || !overviewQuery.data || insightsQuery.isError || !insightsQuery.data) {
    return (
      <ErrorState
        message="Unable to load financial insights."
        onRetry={() => { void overviewQuery.refetch(); void insightsQuery.refetch(); }}
      />
    );
  }

  const ov = overviewQuery.data;
  const insights = insightsQuery.data;
  const briefing = briefingQuery.data;
  const forecast = forecastQuery.data;
  const maxCat = Math.max(1, ...ov.breakdown.map((b) => Number(b.total) || 0));

  return (
    <div className="stack-lg">
      <PageTitle
        title="Financial Insights & Intelligence"
        description="Deterministic pattern analysis, month-over-month comparisons, anomalies, and runway metrics—every insight links to its supporting transactions."
      />

      <Card>
        <div className="flex-between">
          <div className="pill-tabs" role="tablist">
            {PERIODS.map(([code, label]) => (
              <button
                key={code}
                type="button"
                className={`pill-btn ${periodType === code ? 'active' : ''}`}
                onClick={() => setFilter({ period: code, from: '', to: '' })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="inline-actions">
            {periodType === 'CUSTOM' ? (
              <>
                <Input type="date" value={fromDate} onChange={(e) => setFilter({ from: e.target.value })} aria-label="From date" />
                <Input type="date" value={toDate} onChange={(e) => setFilter({ to: e.target.value })} aria-label="To date" />
              </>
            ) : null}
            <Select value={personId} onChange={(e) => setFilter({ person: e.target.value })} aria-label="Household filter">
              <option value="ALL">Whole Household</option>
              {(personsQuery.data || []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
              <option value="SHARED">Shared Only</option>
            </Select>
          </div>
        </div>
      </Card>

      <div className="stat-grid">
        <FinancialSummaryCard
          eyebrow={`Period Spend (${ov.period.label})`}
          value={formatINR(ov.summary.expense)}
          subtitle={`${ov.expenseDelta >= 0 ? '+' : '-'}${formatINR(Math.abs(ov.expenseDelta))} vs ${ov.previousSummary.yearMonth || 'prev'}`}
          tone={ov.expenseDeltaPct > 15 ? 'warning' : 'default'}
        />
        <FinancialSummaryCard
          eyebrow="Savings Rate"
          value={`${Number(ov.summary.savingsRate).toFixed(1)}%`}
          subtitle={`Net savings: ${formatINR(ov.summary.savings)}`}
          tone={ov.summary.savings < 0 ? 'danger' : 'positive'}
        />
        <FinancialSummaryCard
          eyebrow="Month-End Pace Forecast"
          value={forecast ? formatINR(forecast.projectedExpense) : '—'}
          subtitle={forecast ? `Day ${forecast.daysElapsed}/${forecast.totalDays} · Est. savings ${formatINR(forecast.projectedSavings)}` : 'Unavailable'}
        />
        <FinancialSummaryCard
          eyebrow="Liquid Runway"
          value={briefing ? `${briefing.runway.runwayMonths.toFixed(1)} mo` : '—'}
          subtitle={briefing ? `${formatINR(briefing.runway.liquidAssets)} liquid cash reserves` : 'Unavailable'}
        />
      </div>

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
                    <Badge>{ins.kind}</Badge>
                  </div>
                  <div className="muted" style={{ color: 'var(--ink-secondary)' }}>{ins.description}</div>
                  <div className="inline-actions">
                    {ins.supportingTransactionIds.length > 0 ? (
                      <Link
                        to={`/transactions?ids=${encodeURIComponent(ins.supportingTransactionIds.join(','))}`}
                        className="cite-pill"
                      >
                        View {ins.supportingTransactionIds.length} Supporting Transaction(s) →
                      </Link>
                    ) : null}
                    {ins.actionRoute ? (
                      <Link to={ins.actionRoute} className="cite-pill">Open Destination →</Link>
                    ) : null}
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
            <span>{ov.period.label}</span>
          </div>
          {ov.breakdown.length ? (
            <div className="bars tabular">
              {ov.breakdown.map((row) => (
                <Link
                  key={row.category_id}
                  to={`/transactions?category=${encodeURIComponent(row.category_id)}&from=${ov.period.startDate}&to=${ov.period.endDate}${personId !== 'ALL' ? `&person=${encodeURIComponent(personId)}` : ''}`}
                  className="bar-row"
                >
                  <span>{row.category_name || row.category_id}</span>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${((Number(row.total) || 0) / maxCat) * 100}%` }} />
                  </div>
                  <strong>{formatINR(Number(row.total))}</strong>
                </Link>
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
