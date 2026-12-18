import { Link } from 'react-router-dom';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { DateText } from '../../components/ui/DateText';
import { EmptyState } from '../../components/ui/Feedback';
import { StatusPill } from '../../components/ui/StatusPill';
import { kindForType } from '../../lib/format/amount';
import { useAuthorization } from '../../security/useAuthorization';
import type { DashboardOverview } from '../../types/domain';
import { GatedLink } from './GatedLink';
import { WidgetBody, WidgetCard, type WidgetQuery } from './WidgetCard';

export function RecentTransactionsCard({
  overview,
  scope,
  onAddExpense,
}: {
  overview: WidgetQuery<DashboardOverview>;
  scope: string;
  onAddExpense: () => void;
}) {
  const { can, canAccessPath } = useAuthorization();
  const ledger = canAccessPath('/transactions');

  return (
    <WidgetCard area="rec" title="Recent transactions" scope={`Latest 5 · ${scope}`}>
      <WidgetBody query={overview} what="recent transactions" rows={5}>
        {({ recent }) =>
          recent.length ? (
            <>
              <table className="recent-table">
                <caption className="sr-only">Five most recent transactions</caption>
                <thead>
                  <tr>
                    <th scope="col">Merchant</th>
                    <th scope="col" className="recent-category">Category</th>
                    <th scope="col" className="recent-amount">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.slice(0, 5).map((row) => {
                    const merchant = row.merchant || 'Unknown';
                    return (
                      <tr key={row.id}>
                        <td className="recent-merchant">
                          {ledger ? (
                            <Link to={`/transactions?txId=${encodeURIComponent(row.id)}`} title={merchant}>
                              {merchant}
                            </Link>
                          ) : (
                            <span title={merchant}>{merchant}</span>
                          )}
                          <span className="recent-meta">
                            <DateText value={row.txDate} />{' '}
                            {row.status === 'CONFIRMED' ? null : <StatusPill status={row.status} />}
                          </span>
                        </td>
                        <td className="recent-category">{row.categoryName || 'Uncategorized'}</td>
                        <td className="recent-amount">
                          <Amount value={row.amount} kind={kindForType(row.type)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <GatedLink to="/transactions" className="dash-link">
                All transactions
              </GatedLink>
            </>
          ) : (
            <EmptyState
              message="No recent transactions recorded yet."
              action={
                can('transactions.create') ? (
                  <Button variant="secondary" onClick={onAddExpense}>
                    Add expense
                  </Button>
                ) : undefined
              }
            />
          )
        }
      </WidgetBody>
    </WidgetCard>
  );
}
