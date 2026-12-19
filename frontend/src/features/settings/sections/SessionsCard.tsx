import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listSessions, revokeSession, type SessionDto } from '../../../services/api/me';
import { Badge, Button, EmptyState, ErrorState, LoadingState } from '../../../components/common/ui';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { SectionCard } from '../components/SectionCard';
import { ACTIVITY_QUERY_KEY } from './SecurityActivityCard';
import { formatTimestamp } from '../formatting';

export const SESSIONS_QUERY_KEY = ['me', 'sessions'] as const;

interface Props {
  /** Whether the user may revoke sessions (`security.sessions.manage.self`). */
  canRevoke: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function SessionsCard({ canRevoke, onNotify }: Props) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: SESSIONS_QUERY_KEY, queryFn: listSessions });
  const [pending, setPending] = useState<SessionDto | null>(null);

  const revokeMut = useMutation({
    mutationFn: (id: string) => revokeSession(id),
    onSuccess: async () => {
      setPending(null);
      onNotify('Device signed out.');
      await Promise.all([
        client.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ACTIVITY_QUERY_KEY }),
      ]);
    },
    onError: (e: Error) => {
      setPending(null);
      onNotify(e.message, 'error');
      // The session may already be gone (404) or the list stale; show the server's current truth.
      void client.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY });
    },
  });

  return (
    <SectionCard title="Active sessions" subtitle="Devices currently signed in to your account">
      {query.isLoading ? (
        <LoadingState label="Loading sessions..." />
      ) : query.isError || !query.data ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Failed to load sessions'}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.length === 0 ? (
        <EmptyState message="No active sessions." />
      ) : (
        <div className="table-wrap table-stack">
          <table className="table">
            <thead>
              <tr>
                <th>Session</th>
                <th>Signed in</th>
                <th>Last active</th>
                <th>Expires</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((session) => (
                <tr key={session.id}>
                  <td data-label="Session">
                    {session.current ? <Badge>This device</Badge> : <span className="muted">Other device</span>}
                  </td>
                  <td data-label="Signed in" className="muted">{formatTimestamp(session.createdAt)}</td>
                  <td data-label="Last active" className="muted">{formatTimestamp(session.lastAccessAt)}</td>
                  <td data-label="Expires" className="muted">{formatTimestamp(session.expiresAt)}</td>
                  <td>
                    {canRevoke && !session.current ? (
                      <Button size="sm" variant="ghost" onClick={() => setPending(session)} disabled={revokeMut.isPending}>
                        Revoke
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pending ? (
        <ConfirmDialog
          title="Sign out this device?"
          description="The device is signed out immediately and must sign in again to continue."
          confirmLabel="Revoke session"
          onConfirm={() => revokeMut.mutate(pending.id)}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </SectionCard>
  );
}
