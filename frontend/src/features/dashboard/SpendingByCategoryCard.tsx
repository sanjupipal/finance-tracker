import { BarList } from '../../components/ui/BarList';
import { useAuthorization } from '../../security/useAuthorization';
import type { DashboardOverview } from '../../types/domain';
import { GatedLink } from './GatedLink';
import { describePeriod } from './periodText';
import { WidgetBody, WidgetCard, type WidgetQuery } from './WidgetCard';

export function SpendingByCategoryCard({
  overview,
  scope,
  personId,
}: {
  overview: WidgetQuery<DashboardOverview>;
  scope: string;
  /** `ALL`, `SHARED` or a person id; carried into the ledger links. */
  personId: string;
}) {
  const { canAccessPath } = useAuthorization();
  const ledger = canAccessPath('/transactions');
  const period = overview.data ? describePeriod(overview.data.period) : undefined;
  const chip = period ? `${period.short}${period.partial ? ' so far' : ''} · ${scope}` : undefined;

  return (
    <WidgetCard area="cat" title="Spending by category" scope={chip}>
      <WidgetBody query={overview} what="spending by category" rows={5}>
        {(data) => {
          const { startDate, endDate } = data.period;
          const person = personId === 'ALL' ? '' : `&person=${encodeURIComponent(personId)}`;
          return (
            <>
              <BarList
                label="Spending by category"
                scope={chip ?? scope}
                items={data.breakdown.map((row) => ({
                  id: row.category_id,
                  label: row.category_name || row.category_id,
                  value: Number(row.total) || 0,
                  to: ledger
                    ? `/transactions?category=${encodeURIComponent(row.category_id)}&from=${startDate}&to=${endDate}${person}`
                    : undefined,
                }))}
              />
              <GatedLink to="/insights" className="dash-link">
                Open Insights
              </GatedLink>
            </>
          );
        }}
      </WidgetBody>
    </WidgetCard>
  );
}
