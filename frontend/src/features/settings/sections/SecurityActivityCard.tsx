import { useQuery } from '@tanstack/react-query';
import { getSecurityActivity } from '../../../services/api/me';
import { EmptyState, ErrorState, LoadingState } from '../../../components/common/ui';
import { StatusPill } from '../../../components/ui/StatusPill';
import { SectionCard } from '../components/SectionCard';
import { formatTimestamp, humanize, securityEventLabel } from '../formatting';

export const ACTIVITY_QUERY_KEY = ['me', 'security-activity'] as const;
const ACTIVITY_LIMIT = 20;

export function SecurityActivityCard() {
  const query = useQuery({ queryKey: ACTIVITY_QUERY_KEY, queryFn: () => getSecurityActivity(ACTIVITY_LIMIT) });

  return (
    <SectionCard title="Recent security activity" subtitle="Sign-ins, password changes and session events on your account">
      {query.isLoading ? (
        <LoadingState label="Loading activity..." />
      ) : query.isError || !query.data ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Failed to load security activity'}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.length === 0 ? (
        <EmptyState message="No security activity recorded yet." />
      ) : (
        <div className="table-wrap table-stack">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Event</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((event) => (
                <tr key={event.id}>
                  <td data-label="Time" className="muted">{formatTimestamp(event.createdAt)}</td>
                  <td data-label="Event" className="strong">{securityEventLabel(event.eventType)}</td>
                  <td data-label="Outcome"><StatusPill status={event.outcome} label={humanize(event.outcome)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
