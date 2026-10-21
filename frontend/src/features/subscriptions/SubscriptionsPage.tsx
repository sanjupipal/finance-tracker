import { useQuery } from '@tanstack/react-query';
import { getSubscriptions, SubscriptionView } from '../../services/api/subscriptions';
import { Card, EmptyState, ErrorState, LoadingState, PageTitle } from '../../components/common/ui';

export function SubscriptionsPage() {
  const subsQuery = useQuery({ queryKey: ['subscriptions'], queryFn: getSubscriptions });

  if (subsQuery.isLoading) return <LoadingState />;
  if (subsQuery.isError || !subsQuery.data) return <ErrorState message="Unable to load subscription radar." onRetry={() => subsQuery.refetch()} />;

  const subs = subsQuery.data;
  const totalMonthlyOutlay = subs.reduce((sum, s) => sum + (Number(s.monthlyAmount) || 0), 0);
  const totalYearlyOutlay = totalMonthlyOutlay * 12;

  return (
    <div className="stack-lg">
      <PageTitle title="Subscription Renewal & Fee Radar" />

      <p className="muted">
        Automated radar scanning transaction history for recurring monthly and yearly subscription outlays (streaming services, SaaS, utilities, and memberships).
      </p>

      <div className="grid-2">
        <Card>
          <div className="text-sm text-muted">Total Monthly Subscriptions</div>
          <div className="text-2xl font-bold mt-1">₹{totalMonthlyOutlay.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Projected Annual Outlay</div>
          <div className="text-2xl font-bold mt-1">₹{totalYearlyOutlay.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </Card>
      </div>

      <Card>
        <div className="section-heading mb-3">
          <h3>Detected Active Subscriptions</h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Merchant / Service</th>
                <th>Monthly Outlay</th>
                <th>Occurrences Detected</th>
                <th>Last Charged</th>
                <th>Estimated Renewal</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((sub: SubscriptionView) => (
                <tr key={sub.merchant}>
                  <td><strong>{sub.merchant}</strong></td>
                  <td>₹{Number(sub.monthlyAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td><span className="status-pill">{sub.occurrences} charges</span></td>
                  <td>{sub.lastCharged || '—'}</td>
                  <td><span className="text-primary font-medium">Auto-renewing</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!subs.length ? <EmptyState message="No recurring subscriptions detected yet. Import more transactions or statements to activate the radar." /> : null}
        </div>
      </Card>
    </div>
  );
}
