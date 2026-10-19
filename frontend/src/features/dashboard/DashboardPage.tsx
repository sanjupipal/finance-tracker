import { useQuery } from '@tanstack/react-query';
import { currentYearMonth, getForecast, getRunway, loadDashboard } from '../../services/api/dashboard';
import { Badge, Card, EmptyState, ErrorState, LoadingState } from '../../components/common/ui';
import type { CategorySpend, GoalSummary } from '../../types/domain';

const money = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export function DashboardPage() {
  const yearMonth = currentYearMonth();
  const query = useQuery({ queryKey: ['dashboard', yearMonth], queryFn: () => loadDashboard(yearMonth), staleTime: 30_000 });
  const runwayQuery = useQuery({ queryKey: ['runway', yearMonth], queryFn: () => getRunway(yearMonth) });
  const forecastQuery = useQuery({ queryKey: ['forecast', yearMonth], queryFn: () => getForecast(yearMonth) });

  if (query.isLoading) return <LoadingState label="Loading your financial overview..." />;
  if (query.isError || !query.data) return <ErrorState message="Unable to load the dashboard." onRetry={() => query.refetch()} />;
  const { summary, breakdown, goals, recent } = query.data;

  return (
    <div className="stack-lg">
      <section className="hero-card">
        <div><h1>Household Financial Overview</h1><p>Real-time spend, savings rate, and portfolio analytics.</p></div>
        <Badge>Live Sync Active</Badge>
      </section>

      <div className="stat-grid">
        {[
          ['Total Income', money(summary.income), '↑ Monthly stream', 'positive'],
          ['Total Expenses', money(summary.expense), 'From entered logs', 'warning'],
          ['Net Savings', money(summary.savings), 'Net cash flow', 'brand'],
          ['Savings Rate', `${summary.savingsRate}%`, '', 'plain'],
        ].map(([label, value, sub, tone]) => (
          <Card key={label} className="stat-card"><div className="eyebrow">{label}</div><div className={`stat-value ${tone}`}>{value}</div><div className="stat-sub">{sub}</div>{label === 'Savings Rate' ? <div className="progress"><div style={{ width: `${Math.min(100, Math.max(0, summary.savingsRate))}%` }} /></div> : null}</Card>
        ))}
      </div>

      <div className="two-col">
        <Card>
          <div className="section-heading"><h2>Emergency Fund Runway</h2><span>Security Meter</span></div>
          {runwayQuery.data ? (
            <div className="stack-sm mt-3">
              <div className="text-2xl font-bold">{runwayQuery.data.runwayMonths.toFixed(1)} Months</div>
              <div className="muted text-sm">Based on liquid reserves of {money(runwayQuery.data.liquidAssets)} and monthly expenses of {money(runwayQuery.data.monthlyExpense)}.</div>
            </div>
          ) : <div className="muted">Loading runway...</div>}
        </Card>
        <Card>
          <div className="section-heading"><h2>Month-End Cash Flow Forecast</h2><span>Predictive AI</span></div>
          {forecastQuery.data ? (
            <div className="stack-sm mt-3">
              <div className="text-2xl font-bold text-amber-600">{money(forecastQuery.data.projectedExpense)}</div>
              <div className="muted text-sm">Projected total expense ({forecastQuery.data.daysElapsed} of {forecastQuery.data.totalDays} days elapsed). Projected savings: {money(forecastQuery.data.projectedSavings)}.</div>
            </div>
          ) : <div className="muted">Loading forecast...</div>}
        </Card>
      </div>

      <div className="two-col">
        <Card><div className="section-heading"><h2>Spending by Category</h2><span>Current Month</span></div><BarChart rows={breakdown} /></Card>
        <Card><div className="section-heading"><h2>Category Breakdown</h2><span>By Category</span></div><DonutLegend rows={breakdown} /></Card>
      </div>

      <Card><div className="section-heading"><h2>Goals</h2><span>Progress</span></div>{goals.length ? <div className="goal-grid">{goals.map((goal) => <GoalCard key={goal.id} goal={goal} />)}</div> : <EmptyState message="No goals found." />}</Card>

      <Card><div className="section-heading"><h2>Recent Transactions</h2></div>
        {recent.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Merchant</th><th>Amount</th><th>Status</th></tr></thead><tbody>{recent.map((row) => <tr key={row.id}><td>{row.txDate}</td><td>{row.merchant}</td><td className="strong">{money(row.amount)}</td><td><Badge>{row.status}</Badge></td></tr>)}</tbody></table></div> : <EmptyState message="No recent transactions found." />}
      </Card>
    </div>
  );
}

function GoalCard({ goal }: { goal: GoalSummary }) {
  const progress = goal.targetAmount ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100) : 0;
  return (
    <Card>
      <div className="goal-name">{goal.name}</div>
      <div className="muted">{money(goal.currentAmount)} of {money(goal.targetAmount)}</div>
      <div className="progress big"><div style={{ width: `${progress}%` }} /></div>
      <div className="goal-progress-label">{progress.toFixed(0)}% funded</div>
    </Card>
  );
}

function BarChart({ rows }: { rows: CategorySpend[] }) {
  const max = Math.max(1, ...rows.map((row) => row.total));
  if (!rows.length) return <EmptyState message="No category spending data available." />;
  return <div className="bars">{rows.map((row) => <div className="bar-row" key={row.categoryId}><span>{row.categoryId}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${(row.total / max) * 100}%` }} /></div><strong>{money(row.total)}</strong></div>)}</div>;
}

function DonutLegend({ rows }: { rows: CategorySpend[] }) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  if (!rows.length) return <EmptyState message="No category breakdown available." />;
  return <div className="donut-panel"><div className="donut" style={{ background: `conic-gradient(#eab308 0 ${share(rows[0], total)}%, #facc15 0 ${share(rows[0], total) + share(rows[1], total)}%, #fde047 0 ${share(rows[0], total) + share(rows[1], total) + share(rows[2], total)}%, #1e293b 0 100%)` }}><div /></div><div className="legend">{rows.map((row) => <div key={row.categoryId}><span className="legend-dot" /> <span>{row.categoryId}</span><strong>{money(row.total)}</strong></div>)}</div></div>;
}

function share(row: CategorySpend | undefined, total: number) { return row ? (row.total / Math.max(1, total)) * 100 : 0; }
