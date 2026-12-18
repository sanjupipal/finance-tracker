import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams, type LinkProps } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import { getInboxSummary, loadDashboardOverview, updateAccountBalance } from '../../services/api/dashboard';
import { markBillPaid } from '../../services/api/bills';
import { listPersons } from '../../services/api/transactions';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FinancialSummaryCard,
  LoadingState,
  StatusPill,
  Toast,
} from '../../components/common/ui';
import { Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { currentIndianFY, formatINR } from '../../utils/format';
import { useAuthorization } from '../../security/useAuthorization';

/** An in-app link that renders only when the signed-in role may open its destination. */
function GatedLink({ to, ...props }: Omit<LinkProps, 'to'> & { to: string }) {
  const { canAccessPath } = useAuthorization();
  return canAccessPath(to) ? <Link to={to} {...props} /> : null;
}

const PERIODS = [
  ['DAY', 'Day'],
  ['WEEK', 'Week'],
  ['MONTH', 'Month'],
  ['QUARTER', 'Quarter'],
  ['FY', 'Financial Year'],
  ['CUSTOM', 'Custom'],
] as const;

const COLORS = ['#059669', '#2563eb', '#d97706', '#0f172a', '#7c3aed', '#64748b'];

export function DashboardPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { toast, show, clear } = useToast();
  const { setUiContext, openAssistantWithPrompt, setQuickAddOpen } = useAssistant();
  const [searchParams, setSearchParams] = useSearchParams();
  const { can, canAccessPath } = useAuthorization();
  const canAsk = can('assistant.access');
  const canAdd = can('transactions.create');
  const canOpenLedger = canAccessPath('/transactions');
  const canManageAccounts = can('accounts.manage');
  const canManageBills = can('bills.manage');
  const canOpenMailbox = canAccessPath('/transactions?tab=sources');

  const periodType = searchParams.get('period') || 'MONTH';
  const periodValue = searchParams.get('value') || '';
  const personId = searchParams.get('person') || 'ALL';
  const fromDate = searchParams.get('from') || '';
  const toDate = searchParams.get('to') || '';

  const [editAccId, setEditAccId] = useState<string | null>(null);
  const [balInput, setBalInput] = useState('');

  useEffect(() => {
    setUiContext({
      personId: personId === 'ALL' ? undefined : personId,
      periodType,
      yearMonth: periodType === 'MONTH' && periodValue ? periodValue : undefined,
      fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
      toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
      sourceRoute: '/',
    });
  }, [personId, periodType, periodValue, fromDate, toDate, setUiContext]);

  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons, enabled: can('reference.view') });
  const inboxQuery = useQuery({ queryKey: ['inbox-summary'], queryFn: getInboxSummary, enabled: can('transactions.review') });
  const overviewQuery = useQuery({
    queryKey: ['dashboard', 'overview', periodType, periodValue, fromDate, toDate, personId],
    queryFn: () =>
      loadDashboardOverview({
        periodType,
        value: periodValue || undefined,
        fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
        toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
        personId: personId === 'ALL' ? undefined : personId,
      }),
    staleTime: 20_000,
  });

  const balanceMut = useMutation({
    mutationFn: ({ id, bal }: { id: string; bal: number }) =>
      updateAccountBalance(id, { currentBalance: bal }),
    onSuccess: async () => {
      setEditAccId(null);
      setBalInput('');
      await Promise.all([
        client.invalidateQueries({ queryKey: ['dashboard'] }),
        client.invalidateQueries({ queryKey: ['net-worth'] }),
      ]);
      show('Account balance updated.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const payBillMut = useMutation({
    mutationFn: ({ id, txId }: { id: string; txId?: string }) => markBillPaid(id, txId),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['dashboard'] }),
        client.invalidateQueries({ queryKey: ['bills'] }),
      ]);
      show('Bill marked as paid.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const setFilter = (next: Record<string, string>) => {
    const p = new URLSearchParams(searchParams);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setSearchParams(p, { replace: true });
  };

  if (overviewQuery.isLoading) return <LoadingState label="Loading your financial overview..." />;
  if (overviewQuery.isError || !overviewQuery.data) {
    return <ErrorState message="Unable to load your financial overview." onRetry={() => overviewQuery.refetch()} />;
  }

  const d = overviewQuery.data;
  const inbox = can('transactions.review') ? inboxQuery.data : undefined;
  const mailboxAttention = canOpenMailbox && inbox ? inbox.mailboxAttentionCount : 0;
  const totalCat = d.breakdown.reduce((s, r) => s + (Number(r.total) || 0), 0);
  const maxTrend = Math.max(1, ...d.trend.flatMap((t) => [t.income, t.expense]));
  const budgetYm = periodType === 'MONTH' && periodValue ? periodValue : new Date().toISOString().slice(0, 7);
  const [bYear, bMonth] = budgetYm.split('-').map(Number);
  const budgetFrom = `${budgetYm}-01`;
  const budgetTo = `${budgetYm}-${String(new Date(bYear, bMonth, 0).getDate()).padStart(2, '0')}`;

  return (
    <div className="stack-lg">
      <section className="hero-card">
        <div>
          <h1>Financial Overview</h1>
          <p>{d.period.label} ({d.period.startDate} to {d.period.endDate}) · {currentIndianFY()}</p>
        </div>
        <div className="inline-actions">
          <span className="live-chip">
            {d.safeToSpend.mode === 'BALANCE_BACKED' ? 'Cash Verified' : d.safeToSpend.mode === 'CASHFLOW_ESTIMATE' ? 'Estimate Mode' : 'Setup Needed'}
          </span>
          {canAsk ? (
            <Button
              variant="ghost"
              onClick={() =>
                openAssistantWithPrompt('Give me a financial summary for this period.', {
                  personId: personId === 'ALL' ? undefined : personId,
                  periodType,
                  yearMonth: periodType === 'MONTH' && periodValue ? periodValue : undefined,
                  fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
                  toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
                })
              }
            >
              Ask AI
            </Button>
          ) : null}
          {canAdd ? <Button onClick={() => setQuickAddOpen(true)}>+ Add Transaction</Button> : null}
        </div>
      </section>

      {inbox && (inbox.totalActionable > 0 || mailboxAttention > 0 || d.safeToSpend.mode === 'UNCONFIGURED') ? (
        <div className="action-banner" role="region" aria-label="Attention required">
          <div>
            <strong>Action Needed</strong>
            <div className="muted">
              {[
                inbox.needsReviewCount > 0 ? `${inbox.needsReviewCount} transaction(s) awaiting review` : '',
                inbox.pendingDuplicatesCount > 0 ? `${inbox.pendingDuplicatesCount} duplicate candidate(s)` : '',
                mailboxAttention > 0 ? `${mailboxAttention} mailbox sync issue(s)` : '',
                d.safeToSpend.mode === 'UNCONFIGURED' ? 'Add liquid account balances for accurate Safe-to-Spend' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <div className="inline-actions">
            {inbox.totalActionable > 0 ? (
              <GatedLink to="/transactions?tab=review" className="btn btn-primary btn-sm">
                Open Review Queue ({inbox.totalActionable})
              </GatedLink>
            ) : null}
            {mailboxAttention > 0 ? (
              <GatedLink to="/transactions?tab=sources" className="btn btn-ghost btn-sm">Check Mailbox</GatedLink>
            ) : null}
            {d.safeToSpend.mode === 'UNCONFIGURED' ? (
              <GatedLink to="/wealth?tab=accounts" className="btn btn-ghost btn-sm">Set Account Balances</GatedLink>
            ) : null}
          </div>
        </div>
      ) : null}

      <Card>
        <div className="flex-between">
          <div className="pill-tabs" role="tablist" aria-label="Period selector">
            {PERIODS.map(([code, label]) => (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={periodType === code}
                className={`pill-btn ${periodType === code ? 'active' : ''}`}
                onClick={() => setFilter({ period: code, value: '', from: '', to: '' })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="inline-actions">
            {periodType === 'CUSTOM' ? (
              <>
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFilter({ from: e.target.value })}
                  aria-label="From date"
                />
                <Input
                  type="date"
                  value={toDate}
                  onChange={(e) => setFilter({ to: e.target.value })}
                  aria-label="To date"
                />
              </>
            ) : null}
            <Select
              value={personId}
              onChange={(e) => setFilter({ person: e.target.value })}
              aria-label="Household member filter"
            >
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
          eyebrow="Total Income"
          value={formatINR(d.summary.income)}
          tone="positive"
          subtitle="Confirmed income · Transfers excluded"
        />
        <FinancialSummaryCard
          eyebrow="Net Expenses"
          value={formatINR(d.summary.expense)}
          tone={d.expenseDeltaPct > 15 ? 'warning' : 'default'}
          subtitle={`${d.expenseDeltaPct >= 0 ? '↑' : '↓'} ${Math.abs(d.expenseDeltaPct).toFixed(1)}% vs prev (${formatINR(d.previousSummary.expense)})`}
        />
        <FinancialSummaryCard
          eyebrow="Net Savings"
          value={formatINR(d.summary.savings)}
          tone={d.summary.savings < 0 ? 'danger' : 'positive'}
          subtitle={`Savings rate: ${Number(d.summary.savingsRate).toFixed(1)}%`}
        />
        <FinancialSummaryCard
          eyebrow={`Safe to Spend (${d.safeToSpend.windowDays}d)`}
          value={d.safeToSpend.safeToSpend !== null ? formatINR(d.safeToSpend.safeToSpend) : 'Setup needed'}
          tone={d.safeToSpend.deficit ? 'danger' : d.safeToSpend.safeToSpend !== null ? 'positive' : 'warning'}
          subtitle={d.safeToSpend.explanation}
          action={
            d.safeToSpend.safeToSpend === null && canAccessPath('/wealth?tab=accounts') ? (
              <Link to="/wealth?tab=accounts" className="btn btn-ghost btn-sm">Configure Balances →</Link>
            ) : undefined
          }
        />
      </div>

      {d.netWorth ? (
        <Card>
          <div className="section-heading">
            <h2>Household Net Worth Snapshot</h2>
            <GatedLink to="/wealth">Open Investments & Assets →</GatedLink>
          </div>
          <div className="grid-4 tabular">
            <div className="card-sub">
              <div className="eyebrow">Net Worth</div>
              <div className="strong" style={{ fontSize: '20px', marginTop: '4px' }}>{formatINR(d.netWorth.netWorth)}</div>
            </div>
            <div className="card-sub">
              <div className="eyebrow">Liquid Cash</div>
              <div className="strong text-positive" style={{ fontSize: '18px', marginTop: '4px' }}>{formatINR(d.netWorth.liquidAssets)}</div>
            </div>
            <div className="card-sub">
              <div className="eyebrow">Invested Principal</div>
              <div className="strong" style={{ fontSize: '18px', marginTop: '4px' }}>{formatINR(d.netWorth.investedPrincipal)}</div>
            </div>
            <div className="card-sub">
              <div className="eyebrow">Liabilities</div>
              <div className="strong text-negative" style={{ fontSize: '18px', marginTop: '4px' }}>{formatINR(d.netWorth.totalLiabilities)}</div>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="two-col">
        <Card>
          <div className="section-heading">
            <h2>Income vs Expense Trend</h2>
            <span>Last 6 Months</span>
          </div>
          {d.trend.length ? (
            <div className="bars tabular">
              {d.trend.map((t) => (
                <div key={t.yearMonth} className="stack-sm">
                  <div className="flex-between" style={{ fontSize: '12px' }}>
                    <strong>{t.yearMonth}</strong>
                    <span>
                      <span className="text-positive">In {formatINR(t.income, 0)}</span>
                      {' · '}
                      <span className="text-warning">Out {formatINR(t.expense, 0)}</span>
                    </span>
                  </div>
                  <div className="dual-bar-track">
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${(t.income / maxTrend) * 100}%`, background: '#10b981' }} />
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${(t.expense / maxTrend) * 100}%`, background: '#d97706' }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No trend history yet." />
          )}
        </Card>

        <Card>
          <div className="section-heading">
            <h2>Where Money Went</h2>
            <GatedLink to={`/transactions?from=${d.period.startDate}&to=${d.period.endDate}`}>Filter Ledger →</GatedLink>
          </div>
          {d.breakdown.length ? (
            <div className="donut-panel tabular">
              <div
                className="donut"
                style={{ background: `conic-gradient(${buildConicStops(d.breakdown, totalCat)})` }}
                aria-label="Category spend breakdown chart"
              >
                <div />
              </div>
              <div className="legend">
                {d.breakdown.map((row, idx) => (
                  <button
                    key={row.category_id}
                    type="button"
                    className="legend-item"
                    disabled={!canOpenLedger}
                    onClick={() =>
                      navigate(
                        `/transactions?category=${encodeURIComponent(row.category_id)}&from=${d.period.startDate}&to=${d.period.endDate}${personId !== 'ALL' ? `&person=${encodeURIComponent(personId)}` : ''}`,
                      )
                    }
                  >
                    <span className="legend-dot" style={{ background: COLORS[idx % COLORS.length] }} />
                    <span>{row.category_name || row.category_id}</span>
                    <strong>{formatINR(Number(row.total))}</strong>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState message="No confirmed expenses in this period." />
          )}
        </Card>
      </div>

      <div className="two-col">
        <Card>
          <div className="section-heading">
            <h2>Top Insights & Alerts</h2>
            <GatedLink to="/insights">View All Insights →</GatedLink>
          </div>
          {d.insights.length ? (
            <div className="stack-sm">
              {d.insights.slice(0, 4).map((ins) => (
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
                    {ins.supportingTransactionIds.length ? (
                      <GatedLink
                        to={`/transactions?ids=${encodeURIComponent(ins.supportingTransactionIds.join(','))}`}
                        className="cite-pill"
                      >
                        Inspect {ins.supportingTransactionIds.length} transaction(s) →
                      </GatedLink>
                    ) : ins.actionRoute ? (
                      <GatedLink to={ins.actionRoute} className="cite-pill">View Details →</GatedLink>
                    ) : null}
                    {canAsk ? (
                      <button
                        type="button"
                        className="cite-pill"
                        onClick={() =>
                          openAssistantWithPrompt(`Explain: ${ins.title}. ${ins.description}`, {
                            personId: personId === 'ALL' ? undefined : personId,
                            categoryId: ins.categoryId || undefined,
                          })
                        }
                      >
                        Ask AI why
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No spending anomalies or budget alerts right now." />
          )}
        </Card>

        <Card>
          <div className="section-heading">
            <h2>Budgets & Goals</h2>
            <GatedLink to="/planning">Manage Planning →</GatedLink>
          </div>
          {d.budgets.length ? (
            <div className="bars tabular">
              {d.budgets.slice(0, 5).map((b) => (
                <BudgetRow
                  key={b.id}
                  to={`/transactions?category=${encodeURIComponent(b.categoryId)}&from=${budgetFrom}&to=${budgetTo}`}
                  allowed={canOpenLedger}
                >
                  <span>{b.categoryName}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.min(100, b.percentage)}%`,
                        background: b.percentage >= 100 ? '#dc2626' : b.percentage >= 80 ? '#d97706' : '#059669',
                      }}
                    />
                  </div>
                  <strong>{b.percentage.toFixed(0)}%</strong>
                </BudgetRow>
              ))}
            </div>
          ) : (
            <EmptyState
              message="No monthly budgets configured yet."
              action={
                canAccessPath('/planning?tab=budgets') ? (
                  <Link to="/planning?tab=budgets" className="btn btn-ghost btn-sm">Set Monthly Budgets</Link>
                ) : undefined
              }
            />
          )}

          {d.goals.length ? (
            <div className="stack-sm" style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--border)' }}>
              <div className="eyebrow">Active Savings Goals ({d.goals.length})</div>
              {d.goals.slice(0, 2).map((g) => {
                const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
                return (
                  <div key={g.id} className="card-sub tabular">
                    <div className="flex-between">
                      <strong>{g.name}</strong>
                      <span>{pct.toFixed(0)}%</span>
                    </div>
                    <div className="progress"><div style={{ width: `${pct}%` }} /></div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </Card>
      </div>

      <div className="two-col">
        <Card>
          <div className="section-heading">
            <h2>Accounts & Quick Balance</h2>
            <GatedLink to="/wealth?tab=accounts">Manage All →</GatedLink>
          </div>
          {d.accounts.length ? (
            <div className="stack-sm tabular">
              {d.accounts.map((acc) => (
                <div key={acc.id} className="card-sub flex-between">
                  <div>
                    <strong>{acc.name}</strong>
                    <div className="muted">{acc.institution} · {acc.accountType} · {acc.transactionCount} txns</div>
                  </div>
                  <div className="inline-actions">
                    {editAccId === acc.id ? (
                      <>
                        <Input
                          type="number"
                          step="0.01"
                          value={balInput}
                          onChange={(e) => setBalInput(e.target.value)}
                          placeholder="Balance"
                          aria-label={`Balance for ${acc.name}`}
                        />
                        <Button
                          size="sm"
                          onClick={() => balanceMut.mutate({ id: acc.id, bal: Number(balInput || 0) })}
                          disabled={balanceMut.isPending}
                        >
                          Save
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setEditAccId(null)}>Cancel</Button>
                      </>
                    ) : canManageAccounts ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditAccId(acc.id);
                          setBalInput(acc.currentBalance != null ? String(acc.currentBalance) : '');
                        }}
                      >
                        {acc.currentBalance != null ? formatINR(acc.currentBalance) : 'Set Balance'}
                      </Button>
                    ) : (
                      <strong>{acc.currentBalance != null ? formatINR(acc.currentBalance) : '—'}</strong>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              message="No active accounts configured."
              action={
                canAccessPath('/wealth?tab=accounts') ? (
                  <Link to="/wealth?tab=accounts" className="btn btn-primary btn-sm">Add Account</Link>
                ) : undefined
              }
            />
          )}
        </Card>

        <Card>
          <div className="section-heading">
            <h2>Upcoming Bills (15d)</h2>
            <GatedLink to="/planning?tab=bills">Manage Bills →</GatedLink>
          </div>
          {d.upcomingBills.length ? (
            <div className="stack-sm tabular">
              {d.upcomingBills.map((b) => {
                const firstCandidate = b.candidatePayments?.[0];
                return (
                  <div key={b.id} className="card-sub flex-between">
                    <div>
                      <strong>{b.name}</strong>
                      <div className="muted">
                        Due {b.nextDueDate} · <StatusPill status={b.status} />
                        {firstCandidate ? ` · Match: ${firstCandidate.merchant} (${formatINR(firstCandidate.amount)})` : ''}
                      </div>
                    </div>
                    <div className="inline-actions">
                      <strong>{formatINR(b.amount)}</strong>
                      {canManageBills ? (
                        <Button
                          variant="success"
                          size="sm"
                          onClick={() => payBillMut.mutate({ id: b.id, txId: firstCandidate?.id })}
                          disabled={payBillMut.isPending}
                        >
                          {firstCandidate ? 'Confirm Match' : 'Mark Paid'}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState message="No upcoming bills due in the next 15 days." />
          )}
        </Card>
      </div>

      <Card>
        <div className="section-heading">
          <h2>Recent Transactions</h2>
          <GatedLink to="/transactions">View & Filter All →</GatedLink>
        </div>
        {d.recent.length ? (
          <>
            <div className="table-wrap desktop-table-view tabular">
              <table>
                <thead>
                  <tr><th>Date</th><th>Merchant</th><th>Type</th><th>Category</th><th>Amount</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {d.recent.map((row) => (
                    <tr key={row.id}>
                      <td>{row.txDate}</td>
                      <td>
                        {canOpenLedger ? (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => navigate(`/transactions?txId=${encodeURIComponent(row.id)}`)}
                          >
                            {row.merchant || 'Unknown'}
                          </button>
                        ) : (
                          <span>{row.merchant || 'Unknown'}</span>
                        )}
                      </td>
                      <td>{row.type}</td>
                      <td>{row.categoryName || row.categoryId || 'Uncategorized'}</td>
                      <td className="strong">{formatINR(row.amount)}</td>
                      <td><StatusPill status={row.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-card-list tabular">
              {d.recent.map((row) => (
                <div key={row.id} className="mobile-card-item">
                  <div className="mobile-card-row">
                    {canOpenLedger ? (
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => navigate(`/transactions?txId=${encodeURIComponent(row.id)}`)}
                      >
                        {row.merchant || 'Unknown'}
                      </button>
                    ) : (
                      <span>{row.merchant || 'Unknown'}</span>
                    )}
                    <strong className="strong">{formatINR(row.amount)}</strong>
                  </div>
                  <div className="mobile-card-row muted">
                    <span>{row.txDate} · {row.categoryName || 'Uncategorized'}</span>
                    <StatusPill status={row.status} />
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            message="No recent transactions recorded yet."
            action={canAdd ? <Button size="sm" onClick={() => setQuickAddOpen(true)}>+ Add Transaction</Button> : undefined}
          />
        )}
      </Card>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}

function BudgetRow({ to, allowed, children }: { to: string; allowed: boolean; children: ReactNode }) {
  return allowed ? (
    <Link to={to} className="bar-row">{children}</Link>
  ) : (
    <div className="bar-row">{children}</div>
  );
}

function buildConicStops(rows: Array<{ total: number }>, total: number): string {
  if (total <= 0) return '#e2e8f0 0 100%';
  let acc = 0;
  return rows
    .slice(0, 6)
    .map((r, i) => {
      const pct = ((Number(r.total) || 0) / total) * 100;
      const start = acc;
      acc += pct;
      return `${COLORS[i % COLORS.length]} ${start}% ${acc}%`;
    })
    .join(', ');
}
