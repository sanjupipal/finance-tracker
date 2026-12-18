import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  getSyncStats,
  importPaste,
  listBatches,
  resyncMessages,
} from '../../services/api/imports';
import { StatementWizard } from './StatementWizard';
import { GmailTelemetryCard } from './GmailTelemetryCard';
import {
  connectMailbox,
  disconnectMailbox,
  getGoogleAuthUrl,
  getMailboxStatus,
  listMailboxAttachments,
  listMailboxEmails,
  listMailboxJobs,
  listSourceDocuments,
  pauseMailbox,
  retryMailboxFailed,
  syncMailbox,
  type MailboxStatus,
} from '../../services/api/mailbox';
import { listPersons } from '../../services/api/transactions';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  Toast,
} from '../../components/common/ui';
import { Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import type { ImportResult } from '../../types/domain';
import { SMSImportPlugin } from '../../plugins/sms-import';

function stateLabel(status: string): string {
  switch (status) {
    case 'CONNECTED': return 'Connected (OAuth)';
    case 'CONNECTED_DEMO': return 'Connected (Demo Mode)';
    case 'NEEDS_REAUTH': return 'Needs Re-authentication';
    case 'SYNC_FAILED': return 'Sync Failed';
    default: return 'Disconnected';
  }
}

export function SourcesPanel({ onOpenReview }: { onOpenReview: () => void }) {
  const client = useQueryClient();
  const [searchParams] = useSearchParams();
  const connectedParam = searchParams.get('connected');
  const oauthErrorParam = searchParams.get('error');
  const { toast, show, clear } = useToast();

  const [result, setResult] = useState<ImportResult | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [demoEmail, setDemoEmail] = useState('demo.household@example.com');
  const [showDemo, setShowDemo] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<MailboxStatus | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<MailboxStatus | null>(null);

  const batchesQuery = useQuery({ queryKey: ['imports'], queryFn: () => listBatches(5) });
  const syncStatsQuery = useQuery({ queryKey: ['syncStats'], queryFn: getSyncStats, refetchInterval: 30000 });
  const statusQuery = useQuery({ queryKey: ['mailbox-status'], queryFn: () => getMailboxStatus('GMAIL') });
  const docsQuery = useQuery({ queryKey: ['source-documents'], queryFn: listSourceDocuments });
  const jobsQuery = useQuery({ queryKey: ['mailbox-jobs'], queryFn: () => listMailboxJobs('GMAIL') });
  const emailsQuery = useQuery({ queryKey: ['mailbox-emails'], queryFn: () => listMailboxEmails('GMAIL') });
  const attachmentsQuery = useQuery({ queryKey: ['mailbox-attachments'], queryFn: () => listMailboxAttachments('GMAIL') });
  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons });

  const pasteForm = useForm<{ messages: string }>({ defaultValues: { messages: '' } });

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(ios);
  }, []);

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['imports'] }),
      client.invalidateQueries({ queryKey: ['review'] }),
      client.invalidateQueries({ queryKey: ['duplicates'] }),
      client.invalidateQueries({ queryKey: ['transactions'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['settings'] }),
      client.invalidateQueries({ queryKey: ['reference-data'] }),
      client.invalidateQueries({ queryKey: ['syncStats'] }),
      client.invalidateQueries({ queryKey: ['inbox-summary'] }),
      client.invalidateQueries({ queryKey: ['mailbox-status'] }),
      client.invalidateQueries({ queryKey: ['mailbox-jobs'] }),
      client.invalidateQueries({ queryKey: ['mailbox-emails'] }),
      client.invalidateQueries({ queryKey: ['mailbox-attachments'] }),
      client.invalidateQueries({ queryKey: ['source-documents'] }),
      client.invalidateQueries({ queryKey: ['accounts'] }),
      client.invalidateQueries({ queryKey: ['credit-cards'] }),
      client.invalidateQueries({ queryKey: ['wealth'] }),
      client.invalidateQueries({ queryKey: ['insights'] }),
      client.invalidateQueries({ queryKey: ['net-worth'] }),
    ]);
  };

  const paste = useMutation({
    mutationFn: (messages: string) => importPaste(messages),
    onSuccess: async (data) => {
      setResult(data);
      await invalidateAll();
      pasteForm.reset();
      show('Messages imported.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const resync = useMutation({
    mutationFn: () => resyncMessages(),
    onSuccess: async (data) => {
      setResult(data);
      await invalidateAll();
      show(`Resync complete: ${data.confirmed} confirmed, ${data.review} needing review.`);
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const connectOAuth = useMutation({
    mutationFn: () => getGoogleAuthUrl(selectedPersonId || undefined),
    onSuccess: (res) => { window.location.href = res.authUrl; },
    onError: (err: Error) => show(err.message || 'Google OAuth is not configured.', 'error'),
  });

  const demoConnect = useMutation({
    mutationFn: () => connectMailbox('GMAIL', demoEmail.trim() || undefined),
    onSuccess: async () => {
      await invalidateAll();
      setShowDemo(false);
      show('Connected Gmail in Demo Mode.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const syncGmail = useMutation({
    mutationFn: ({ connectionId, forceFull = false }: { connectionId?: string; forceFull?: boolean }) =>
      syncMailbox('GMAIL', connectionId, forceFull),
    onSuccess: async (res) => {
      await invalidateAll();
      show(`Gmail sync (${res.syncType || 'SYNC'}): ${res.messagesProcessed ?? 0} scanned, ${res.imported ?? res.statementsProcessed ?? 0} imported.`);
    },
    onError: async (err: Error) => {
      await client.invalidateQueries({ queryKey: ['mailbox-status'] });
      show(err.message || 'Gmail sync failed.', 'error');
    },
  });

  const pauseGmail = useMutation({
    mutationFn: (paused: boolean) => pauseMailbox('GMAIL', paused),
    onSuccess: async (st) => {
      await invalidateAll();
      show(st.syncPaused ? 'Gmail automatic sync paused.' : 'Gmail sync resumed.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const retryFailedGmail = useMutation({
    mutationFn: () => retryMailboxFailed('GMAIL'),
    onSuccess: async (res) => {
      await invalidateAll();
      show(`Retried failures: ${res.messagesProcessed ?? 0} processed, ${res.attachmentsImported ?? 0} attachments imported.`);
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const disconnectMut = useMutation({
    mutationFn: ({ connectionId, purgeData }: { connectionId?: string; purgeData: boolean }) =>
      disconnectMailbox('GMAIL', connectionId, purgeData),
    onSuccess: async (_, vars) => {
      setPurgeTarget(null);
      setDisconnectTarget(null);
      await invalidateAll();
      show(vars.purgeData ? 'Disconnected and purged synced source records.' : 'Disconnected mailbox.');
    },
    onError: (err: Error) => {
      setPurgeTarget(null);
      setDisconnectTarget(null);
      show(err.message, 'error');
    },
  });

  const handleIOSPicker = async () => {
    try {
      const fileResult = await SMSImportPlugin.presentDocumentPicker();
      if (['txt', 'csv', 'json'].includes(fileResult.contentType)) {
        const lines = fileResult.content.split('\n').filter((l: string) => l.trim());
        paste.mutate(lines.join('\n'));
      } else {
        show('Unsupported format. Use .txt, .csv, or .json.', 'error');
      }
    } catch (error: unknown) {
      show(error instanceof Error ? error.message : 'Failed to import file', 'error');
    }
  };

  if (batchesQuery.isLoading || statusQuery.isLoading) return <LoadingState label="Loading sources & import history..." />;
  if (batchesQuery.isError || !batchesQuery.data) {
    return <ErrorState message="Unable to load import sources." onRetry={() => batchesQuery.refetch()} />;
  }

  const rootStatus = statusQuery.data;
  const connections: MailboxStatus[] = rootStatus?.connections?.length
    ? rootStatus.connections
    : rootStatus && rootStatus.status !== 'DISCONNECTED'
      ? [rootStatus]
      : [];
  const persons = personsQuery.data || [];
  const docs = docsQuery.data || [];
  const syncStats = syncStatsQuery.data;
  const batches = batchesQuery.data;

  return (
    <div className="stack-lg">
      {connectedParam === 'true' ? (
        <div className="action-banner" style={{ borderLeftColor: 'var(--primary)' }}>
          <strong>Gmail OAuth authorization succeeded.</strong>
          <Button size="sm" onClick={() => syncGmail.mutate({ connectionId: undefined })}>Sync Gmail Now</Button>
        </div>
      ) : oauthErrorParam ? (
        <div className="action-banner" style={{ borderLeftColor: 'var(--danger)' }}>
          <strong className="field-error">Gmail OAuth authorization failed ({oauthErrorParam}).</strong>
        </div>
      ) : null}

      {result ? (
        <Card>
          <div className="flex-between" style={{ marginBottom: '10px' }}>
            <strong>Latest Import Summary</strong>
            {(result.review > 0 || result.duplicates > 0) ? (
              <Button size="sm" onClick={onOpenReview}>
                Review {result.review + result.duplicates} Item(s) →
              </Button>
            ) : null}
          </div>
          <div className="import-grid tabular">
            {[
              ['Total', result.total],
              ['Confirmed', result.confirmed],
              ['Needs Review', result.review],
              ['Duplicates', result.duplicates],
              ['Ignored', result.ignored],
              ['Failed', result.failed],
              ['Accounts +', result.accountsCreated || 0],
              ['Rules +', result.rulesCreated || 0],
            ].map(([label, val]) => (
              <div key={String(label)} className="card-sub">
                <div className="eyebrow">{label}</div>
                <div className="strong" style={{ fontSize: '20px' }}>{val}</div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <StatementWizard onImported={invalidateAll} />

      <div className="two-col">
        <Card className="stack-md">
          <div className="section-heading">
            <h2>Paste SMS / Wallet Alerts</h2>
            <Button size="sm" variant="ghost" onClick={() => resync.mutate()} disabled={resync.isPending}>
              {resync.isPending ? 'Resyncing...' : 'Reprocess Raw Messages'}
            </Button>
          </div>
          <form
            className="stack-md"
            onSubmit={pasteForm.handleSubmit(({ messages }) => {
              if (!messages.trim()) { show('Paste at least one message.', 'error'); return; }
              paste.mutate(messages);
            })}
          >
            <textarea
              className="field textarea"
              rows={5}
              placeholder="Paste bank, UPI, or credit card SMS alerts here (one per line)..."
              {...pasteForm.register('messages')}
            />
            <div className="inline-actions">
              <Button type="submit" disabled={paste.isPending}>
                {paste.isPending ? 'Importing...' : 'Import Pasted Messages'}
              </Button>
              {isIOS ? <Button variant="ghost" onClick={handleIOSPicker}>Import from iOS Files</Button> : null}
            </div>
          </form>
        </Card>

        <Card className="stack-md">
          <h2 className="card-title">Message Sync Telemetry</h2>
          {syncStats ? (
            <div className="import-grid tabular">
              <div className="card-sub"><div className="eyebrow">Raw Messages</div><div className="strong">{syncStats.totalRawMessages}</div></div>
              <div className="card-sub"><div className="eyebrow">Confirmed Tx</div><div className="strong">{syncStats.confirmedTransactions}</div></div>
              <div className="card-sub"><div className="eyebrow">Pending Review</div><div className="strong">{syncStats.reviewTransactions}</div></div>
              <div className="card-sub"><div className="eyebrow">Last Sync</div><div className="strong">{syncStats.lastSyncTime || 'Never'}</div></div>
            </div>
          ) : <EmptyState message="No sync telemetry available." />}
        </Card>
      </div>

      <Card className="stack-md">
        <div className="flex-between">
          <div>
            <h2 className="card-title" style={{ marginBottom: '2px' }}>Automated Gmail Mailbox Sync</h2>
            <p className="muted">Read-only gmail.readonly access with AES-GCM encrypted tokens. OTPs & personal emails are ignored.</p>
          </div>
          {rootStatus ? <Badge>{stateLabel(rootStatus.status)}</Badge> : null}
        </div>
        <div className="inline-form">
          <Select aria-label="Household Member" value={selectedPersonId} onChange={(e) => setSelectedPersonId(e.target.value)}>
            <option value="">All / Household Default</option>
            {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Button onClick={() => connectOAuth.mutate()} disabled={connectOAuth.isPending}>
            {connectOAuth.isPending ? 'Redirecting...' : 'Connect Gmail (Google OAuth)'}
          </Button>
          <Button variant="ghost" onClick={() => setShowDemo((v) => !v)}>
            {showDemo ? 'Hide Demo Option' : 'Demo Mailbox (Local Testing)'}
          </Button>
        </div>
        {showDemo ? (
          <div className="inline-form">
            <Input type="email" value={demoEmail} onChange={(e) => setDemoEmail(e.target.value)} aria-label="Demo Mailbox Email" />
            <Button variant="dark" onClick={() => demoConnect.mutate()} disabled={demoConnect.isPending}>
              {demoConnect.isPending ? 'Connecting...' : 'Enable Demo Mailbox'}
            </Button>
          </div>
        ) : null}
        {connections.length > 0 ? (
          <div className="stack-sm">
            {connections.map((conn, idx) => (
              <div key={conn.id || idx} className="card-sub flex-between">
                <div>
                  <strong>{conn.providerAccountId || 'Gmail Account'}</strong>
                  <div className="muted">
                    {stateLabel(conn.status)} · Last sync: {conn.lastSyncTime ? new Date(conn.lastSyncTime).toLocaleString('en-IN') : 'Never'}
                    {conn.historyId ? ` · Cursor #${conn.historyId}` : ''}
                    {conn.syncPaused ? ' · PAUSED' : ''}
                  </div>
                  {conn.lastErrorMessage ? <div className="field-error">{conn.lastErrorMessage}</div> : null}
                </div>
                <div className="inline-actions">
                  {conn.status === 'NEEDS_REAUTH' ? (
                    <Button size="sm" onClick={() => connectOAuth.mutate()}>Reconnect</Button>
                  ) : (
                    <>
                      <Button variant="success" size="sm" onClick={() => syncGmail.mutate({ connectionId: conn.id })} disabled={syncGmail.isPending || conn.syncPaused}>Sync Now</Button>
                      <Button variant="ghost" size="sm" onClick={() => syncGmail.mutate({ connectionId: conn.id, forceFull: true })} disabled={syncGmail.isPending || conn.syncPaused}>Full Resync</Button>
                      <Button variant="ghost" size="sm" onClick={() => pauseGmail.mutate(!conn.syncPaused)} disabled={pauseGmail.isPending}>
                        {conn.syncPaused ? 'Resume' : 'Pause'}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => retryFailedGmail.mutate()} disabled={retryFailedGmail.isPending}>Retry Failed</Button>
                    </>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setDisconnectTarget(conn)}>Disconnect</Button>
                  <Button variant="danger" size="sm" onClick={() => setPurgeTarget(conn)}>Purge</Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <GmailTelemetryCard
        jobs={jobsQuery.data || []}
        emails={emailsQuery.data || []}
        attachments={attachmentsQuery.data || []}
      />

      <div className="two-col">
        <Card>
          <h2 className="card-title">Recent Import Batches</h2>
          {batches.length ? (
            <>
              <div className="table-wrap desktop-table-view tabular">
                <table>
                  <thead><tr><th>Source</th><th>Total</th><th>Confirmed</th><th>Review</th><th>Rules +</th><th>Status</th></tr></thead>
                  <tbody>
                    {batches.map((b, i) => (
                      <tr key={i}>
                        <td>{b.source}</td><td>{b.totalMessages}</td><td>{b.successfulMessages}</td>
                        <td>{b.reviewMessages}</td><td>{b.rulesCreated}</td><td><StatusPill status={b.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-card-list tabular">
                {batches.map((b, i) => (
                  <div key={i} className="mobile-card-item">
                    <div className="mobile-card-row"><strong>{b.source}</strong><StatusPill status={b.status} /></div>
                    <div className="mobile-card-row muted"><span>Total {b.totalMessages} · Confirmed {b.successfulMessages}</span><span>Review {b.reviewMessages}</span></div>
                  </div>
                ))}
              </div>
            </>
          ) : <EmptyState message="No import batches yet." />}
        </Card>

        <Card>
          <h2 className="card-title">Indexed Source Documents ({docs.length})</h2>
          {docs.length ? (
            <>
              <div className="table-wrap desktop-table-view">
                <table>
                  <thead><tr><th>Provider</th><th>Type</th><th>Status</th><th>Date</th></tr></thead>
                  <tbody>
                    {docs.slice(0, 10).map((doc) => (
                      <tr key={doc.id}>
                        <td><Badge>{doc.sourceProvider}</Badge></td>
                        <td>{doc.documentType}</td>
                        <td><StatusPill status={doc.processingStatus} /></td>
                        <td className="muted">{doc.docDate || new Date(doc.createdAt).toLocaleDateString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-card-list">
                {docs.slice(0, 10).map((doc) => (
                  <div key={doc.id} className="mobile-card-item">
                    <div className="mobile-card-row"><Badge>{doc.sourceProvider}</Badge><StatusPill status={doc.processingStatus} /></div>
                    <div className="mobile-card-row muted"><span>{doc.documentType}</span><span>{doc.docDate || new Date(doc.createdAt).toLocaleDateString('en-IN')}</span></div>
                  </div>
                ))}
              </div>
            </>
          ) : <EmptyState message="No indexed statements or email receipts yet." />}
        </Card>
      </div>

      {disconnectTarget ? (
        <ConfirmDialog
          title="Disconnect Mailbox"
          description={`Disconnect ${disconnectTarget.providerAccountId || 'this mailbox'} and stop automatic syncing? Existing synced documents and confirmed transactions remain intact.`}
          confirmLabel="Disconnect"
          onCancel={() => setDisconnectTarget(null)}
          onConfirm={() => disconnectMut.mutate({ connectionId: disconnectTarget.id, purgeData: false })}
        />
      ) : null}
      {purgeTarget ? (
        <ConfirmDialog
          title="Disconnect and Purge Synced Data"
          description={`Disconnect ${purgeTarget.providerAccountId || 'this mailbox'} and delete its indexed source documents and search chunks? Confirmed transactions remain intact.`}
          confirmLabel="Disconnect & Purge"
          onCancel={() => setPurgeTarget(null)}
          onConfirm={() => disconnectMut.mutate({ connectionId: purgeTarget.id, purgeData: true })}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
