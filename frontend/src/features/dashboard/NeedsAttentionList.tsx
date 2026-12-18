import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Skeleton, WidgetError } from '../../components/ui/Feedback';
import { CheckIcon } from '../../components/ui/icons';
import { useAuthorization } from '../../security/useAuthorization';
import type { BudgetResponse, DashboardOverview, InboxSummary } from '../../types/domain';
import { WidgetCard, type WidgetQuery } from './WidgetCard';

interface Item {
  id: string;
  count: number;
  label: string;
  detail?: string;
  action: string;
  to?: string;
  onSelect?: () => void;
}

export function NeedsAttentionList({
  overview,
  inbox,
  budgets,
  onSetBalances,
}: {
  overview: WidgetQuery<DashboardOverview>;
  inbox: WidgetQuery<InboxSummary>;
  budgets: WidgetQuery<BudgetResponse[]>;
  onSetBalances: () => void;
}) {
  const { can, canAccessPath } = useAuthorization();
  const counts = can('transactions.review') ? inbox.data : undefined;
  const sources = can('transactions.review') ? [overview, inbox, budgets] : [overview, budgets];

  const sts = overview.data?.safeToSpend;
  const untracked = sts?.untrackedAccounts ?? [];
  const overBudget = (budgets.data ?? []).filter((budget) => budget.percentage >= 100);
  const overdueBills = (overview.data?.upcomingBills ?? []).filter((bill) => bill.daysUntilDue < 0);
  const overdueCards = (sts?.overdueItems ?? []).filter((item) => item.kind === 'CARD');

  const all: Item[] = [
    {
      id: 'review',
      count: counts?.needsReviewCount ?? 0,
      label: 'Transactions to review',
      action: 'Review',
      to: '/transactions?tab=review',
    },
    {
      id: 'duplicates',
      count: counts?.pendingDuplicatesCount ?? 0,
      label: 'Possible duplicates',
      action: 'Resolve',
      to: '/transactions?tab=review',
    },
    {
      id: 'balances',
      count: untracked.length,
      label: 'Balances missing',
      detail: untracked.join(', '),
      action: 'Set balances',
      onSelect: can('accounts.manage') ? onSetBalances : undefined,
    },
    {
      id: 'budgets',
      count: overBudget.length,
      label: 'Over budget',
      detail: overBudget.map((budget) => budget.categoryName).join(', '),
      action: 'View',
      to: '/planning?tab=budgets',
    },
    {
      id: 'mailbox',
      // The server only reports mailbox trouble to roles that can act on it; checked here too.
      count: canAccessPath('/transactions?tab=sources') ? (counts?.mailboxAttentionCount ?? 0) : 0,
      label: 'Mailbox needs attention',
      action: 'Open',
      to: '/transactions?tab=sources',
    },
    {
      id: 'overdue-bills',
      count: overdueBills.length,
      label: 'Overdue bills',
      detail: overdueBills.map((bill) => bill.name).join(', '),
      action: 'Pay bills',
      to: '/planning?tab=bills',
    },
    {
      id: 'overdue-cards',
      count: overdueCards.length,
      label: 'Overdue card dues',
      detail: overdueCards.map((item) => item.name).join(', '),
      action: 'Pay cards',
      to: '/wealth?tab=cards',
    },
  ];
  const items = all.filter((item) => item.count > 0);

  const failed = sources.filter((source) => source.data === undefined && source.isError);
  const loading = sources.some((source) => source.data === undefined && !source.isError);

  return (
    <WidgetCard area="att" title="Needs attention" scope="Household">
      {items.length ? (
        <ul className="att-list">
          {items.map((item) => (
            <li key={item.id}>
              <span className="att-count">{item.count}</span>
              <span className="att-text">
                <strong>{item.label}</strong>
                {item.detail ? <span className="muted">{item.detail}</span> : null}
              </span>
              {item.to && canAccessPath(item.to) ? (
                <Link to={item.to} className="btn btn-secondary" aria-label={`${item.action}: ${item.label}`}>
                  {item.action}
                </Link>
              ) : item.onSelect ? (
                <Button variant="secondary" onClick={item.onSelect}>
                  {item.action}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {loading ? <Skeleton rows={3} /> : null}
      {failed.length ? (
        <WidgetError
          what="everything that needs attention"
          onRetry={() => failed.forEach((source) => void source.refetch())}
        />
      ) : null}
      {!items.length && !loading && !failed.length ? (
        <p className="att-clear">
          <CheckIcon />
          Nothing needs your attention
        </p>
      ) : null}
    </WidgetCard>
  );
}
