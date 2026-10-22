import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getMailboxStatus, getGoogleAuthUrl, disconnectMailbox, syncMailbox, listSourceDocuments } from '../../services/api/mailbox';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { useToast } from '../../hooks';

export function MailboxPage() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();

  const statusQuery = useQuery({ queryKey: ['mailbox-status'], queryFn: () => getMailboxStatus('GMAIL') });
  const docsQuery = useQuery({ queryKey: ['mailbox-docs'], queryFn: listSourceDocuments });

  const connectMutation = useMutation({
    mutationFn: getGoogleAuthUrl,
    onSuccess: (res) => {
      window.location.href = res.authUrl;
    },
    onError: (e: Error) => show(e.message, 'error')
  });

  const disconnectMutation = useMutation({
    mutationFn: () => disconnectMailbox('GMAIL'),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['mailbox-status'] });
      show('Gmail disconnected.');
    },
    onError: (e: Error) => show(e.message, 'error')
  });

  const syncMutation = useMutation({
    mutationFn: () => syncMailbox('GMAIL'),
    onSuccess: async (res) => {
      await client.invalidateQueries({ queryKey: ['mailbox-docs'] });
      await client.invalidateQueries({ queryKey: ['transactions'] });
      await client.invalidateQueries({ queryKey: ['dashboard'] });
      show(`Sync complete: ${res.messagesDiscovered} messages discovered, ${res.statementsProcessed} statements processed.`);
    },
    onError: (e: Error) => show(e.message, 'error')
  });

  if (statusQuery.isLoading) return <LoadingState />;
  if (statusQuery.isError || !statusQuery.data) return <ErrorState message="Unable to load mailbox status." onRetry={() => statusQuery.refetch()} />;

  const status = statusQuery.data;

  return (
    <div className="stack-lg">
      <PageTitle title="Mailbox Intelligence & Statements" />

      <Card>
        <div className="section-heading mb-3">
          <h3>Gmail Authorization & Connection</h3>
        </div>
        <p className="muted mb-4">
          Connect your Google account securely via official OAuth 2.0 redirect (read-only <code>gmail.readonly</code> scope) to automatically discover e-statements, payment alerts, and credit card summaries.
        </p>

        {status.connected ? (
          <div className="stack-md">
            <div className="p-4 bg-green-50 border border-green-200 rounded flex-between">
              <div>
                <strong className="text-green-800">Connected to Gmail</strong>
                <div className="text-sm text-green-700 mt-1">Account: {status.providerAccountId}</div>
                <div className="text-xs text-green-600 mt-1">Last synced: {status.lastSyncTime || 'Never'}</div>
              </div>
              <div className="flex gap-2">
                <Button variant="dark" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
                  {syncMutation.isPending ? 'Syncing...' : 'Sync Now'}
                </Button>
                <Button variant="danger" onClick={() => disconnectMutation.mutate()} disabled={disconnectMutation.isPending}>
                  Disconnect
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="stack-md max-w-md">
            <Button onClick={() => connectMutation.mutate()} disabled={connectMutation.isPending}>
              {connectMutation.isPending ? 'Redirecting to Google...' : 'Connect Gmail Account (Google OAuth)'}
            </Button>
          </div>
        )}
      </Card>

      <Card>
        <div className="section-heading mb-3">
          <h3>Discovered Financial Documents & Audit Trail</h3>
        </div>
        <div className="table-wrap desktop-table-view">
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Provider Message ID</th>
                <th>Period</th>
                <th>Status</th>
                <th>Extracted Metadata</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {docsQuery.data?.map((doc) => (
                <tr key={doc.id}>
                  <td><span className="status-pill">{doc.documentType}</span></td>
                  <td><code>{doc.providerMessageId}</code></td>
                  <td>{doc.statementPeriod || '—'}</td>
                  <td><span className={`status-pill ${doc.processingStatus.toLowerCase()}`}>{doc.processingStatus}</span></td>
                  <td><code className="text-xs">{doc.extractionMetadata || '—'}</code></td>
                  <td>{doc.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!docsQuery.data?.length ? <EmptyState message="No financial documents discovered yet. Connect and click Sync Now." /> : null}
        </div>

        <div className="mobile-card-list">
          {docsQuery.data?.map((doc) => (
            <div key={doc.id} className="mobile-card-item">
              <div className="mobile-card-row">
                <span className="font-bold">{doc.documentType}</span>
                <span className={`status-pill ${doc.processingStatus.toLowerCase()}`}>{doc.processingStatus}</span>
              </div>
              <div className="mobile-card-row text-xs text-muted">
                <span>Period: {doc.statementPeriod || '—'}</span>
                <span>{doc.createdAt}</span>
              </div>
              <div className="mobile-card-row text-xs">
                <code>{doc.providerMessageId}</code>
              </div>
            </div>
          ))}
          {!docsQuery.data?.length ? <EmptyState message="No financial documents discovered yet. Connect and click Sync Now." /> : null}
        </div>
      </Card>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
