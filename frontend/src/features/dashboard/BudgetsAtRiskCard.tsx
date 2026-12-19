import { Link } from 'react-router-dom';
import { Meter } from '../../components/ui/Meter';
import { useAuthorization } from '../../security/useAuthorization';
import type { BudgetResponse } from '../../types/domain';
import { GatedLink } from './GatedLink';
import { WidgetBody, WidgetCard, type WidgetQuery } from './WidgetCard';

const AT_RISK = 80;
const MAX = 4;

/** Always the current calendar month, whatever the dashboard period (spec D4). */
export function BudgetsAtRiskCard({ budgets, yearMonth }: { budgets: WidgetQuery<BudgetResponse[]>; yearMonth: string }) {
  const { canAccessPath } = useAuthorization();
  const ledger = canAccessPath('/transactions');
  const [year, month] = yearMonth.split('-').map(Number);
  const to = `${yearMonth}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;

  return (
    <WidgetCard area="bud" title="Budgets at risk" scope="This month · household-wide">
      <WidgetBody query={budgets} what="budgets">
        {(rows) => {
          if (!rows.length) {
            return (
              <div className="dash-empty">
                <p>Set a monthly budget to be warned before you overspend.</p>
                <GatedLink to="/planning?tab=budgets" className="btn btn-secondary">
                  Set a monthly budget
                </GatedLink>
              </div>
            );
          }
          const risky = rows.filter((row) => row.percentage >= AT_RISK).sort((a, b) => b.percentage - a.percentage);
          const onTrack = rows.length - risky.length;
          return (
            <>
              {risky.length ? (
                <ul className="budget-list">
                  {risky.slice(0, MAX).map((row) => (
                    <li key={row.id}>
                      {ledger ? (
                        <Link
                          to={`/transactions?category=${encodeURIComponent(row.categoryId)}&from=${yearMonth}-01&to=${to}`}
                        >
                          {row.categoryName}
                        </Link>
                      ) : (
                        <span>{row.categoryName}</span>
                      )}
                      <Meter
                        value={row.actualSpent}
                        max={row.budgetAmount}
                        percentage={row.percentage}
                        label={`${row.categoryName} budget`}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="muted">
                {risky.length === 0
                  ? `All ${rows.length} budgets on track`
                  : risky.length > MAX
                    ? `${risky.length - MAX} more at risk`
                    : onTrack
                      ? `${onTrack} other ${onTrack === 1 ? 'budget is' : 'budgets are'} on track`
                      : null}{' '}
                <GatedLink to="/planning?tab=budgets" className="dash-link">
                  Budget
                </GatedLink>
              </p>
            </>
          );
        }}
      </WidgetBody>
    </WidgetCard>
  );
}
