import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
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
  type SourceDocument,
} from '../../services/api/mailbox';
import { listPersons } from '../../services/api/transactions';
import { ActionMenu, type ActionItem } from '../../components/ui/ActionMenu';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateText } from '../../components/ui/DateText';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, InlineAlert, LoadingState, WidgetError } from '../../components/ui/Feedback';
import { Input, Select } from '../../components/ui/Form';
import { ChevronDownIcon } from '../../components/ui/icons';
import { Badge, StatusPill } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { useToast } from '../../hooks';
import type { ImportBatchView, ImportResult } from '../../types/domain';
import { SMSImportPlugin } from '../../plugins/sms-import';
import { codeLabel, formatDateTime, sourceLabel } from './labels';

function stateLabel(status: string): string {
  switch (status) {
    case 'CONNECTED': return 'Connected';
    case 'CONNECTED_DEMO': return 'Connected (demo)';
    case 'NEEDS_REAUTH': return 'Sign in again';
    case 'SYNC_FAILED': return 'Sync failed';
    default: return 'Disconnected';
  }
}

/** The demo mailbox is a development aid; a production build never offers it. */
const DEMO_AVAILABLE = import.meta.env.DEV;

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
  const docs = (docsQuery.data || []).slice(0, 10);
  const syncStats = syncStatsQuery.data;
  const batches = batchesQuery.data.map((batch, index) => ({ ...batch, key: String(index) }));

  type BatchRow = ImportBatchView & { key: string };
  const batchColumns: Array<Column<BatchRow>> = [
    { id: 'source', header: 'Source', cell: (b) => sourceLabel(b.source) },
    { id: 'total', header: 'Total', align: 'end', cell: (b) => b.totalMessages },
    { id: 'confirmed', header: 'Confirmed', align: 'end', cell: (b) => b.successfulMessages },
    { id: 'review', header: 'Review', align: 'end', cell: (b) => b.reviewMessages },
    { id: 'rules', header: 'New rules', align: 'end', cell: (b) => b.rulesCreated },
    { id: 'status', header: 'Status', cell: (b) => <StatusPill status={b.status} label={codeLabel(b.status)} /> },
  ];

  const docColumns: Array<Column<SourceDocument>> = [
    { id: 'provider', header: 'Provider', cell: (d) => <Badge>{codeLabel(d.sourceProvider)}</Badge> },
    { id: 'type', header: 'Type', cell: (d) => codeLabel(d.documentType) },
    {
      id: 'status',
      header: 'Status',
      cell: (d) => <StatusPill status={d.processingStatus} label={codeLabel(d.processingStatus)} />,
    },
    { id: 'date', header: 'Date', cell: (d) => <DateText value={d.docDate || d.createdAt} /> },
  ];

  const connectionActions = (conn: MailboxStatus): ActionItem[] => [
    ...(conn.status === 'NEEDS_REAUTH'
      ? []
      : [
          {
            id: 'full',
            label: 'Full resync',
            disabled: syncGmail.isPending || conn.syncPaused,
            onSelect: () => syncGmail.mutate({ connectionId: conn.id, forceFull: true }),
          },
          {
            id: 'pause',
            label: conn.syncPaused ? 'Resume automatic sync' : 'Pause automatic sync',
            disabled: pauseGmail.isPending,
            onSelect: () => pauseGmail.mutate(!conn.syncPaused),
          },
          {
            id: 'retry',
            label: 'Retry failed',
            disabled: retryFailedGmail.isPending,
            onSelect: () => retryFailedGmail.mutate(),
          },
        ]),
    { id: 'disconnect', label: 'Disconnect', onSelect: () => setDisconnectTarget(conn) },
    { id: 'purge', label: 'Purge synced data', tone: 'danger' as const, onSelect: () => setPurgeTarget(conn) },
  ];

  return (
    <div className="stack-lg">
      {connectedParam === 'true' ? (
        <InlineAlert
          variant="success"
          action={<Button onClick={() => syncGmail.mutate({ connectionId: undefined })}>Sync Gmail now</Button>}
        >
          Gmail authorization succeeded.
        </InlineAlert>
      ) : oauthErrorParam ? (
        <InlineAlert variant="error">Gmail authorization failed ({codeLabel(oauthErrorParam)}).</InlineAlert>
      ) : null}

      {result ? (
        <Card className="stack-md">
          <div className="flex-between">
            <h2 className="card-title">Latest import</h2>
            {(result.review > 0 || result.duplicates > 0) ? (
              <Button onClick={onOpenReview}>
                {result.review + result.duplicates === 1 ? 'Review 1 item' : `Review ${result.review + result.duplicates} items`}
              </Button>
            ) : null}
          </div>
          <dl className="import-grid tabular stat-grid">
            {[
              ['Total', result.total],
              ['Confirmed', result.confirmed],
              ['Needs review', result.review],
              ['Duplicates', result.duplicates],
              ['Ignored', result.ignored],
              ['Failed', result.failed],
              ['New accounts', result.accountsCreated || 0],
              ['New rules', result.rulesCreated || 0],
            ].map(([label, val]) => (
              <div key={String(label)} className="card-sub">
                <dt className="metric-label">{label}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}

      <StatementWizard onImported={invalidateAll} />

      <Card className="stack-md">
        <div className="flex-between">
          <h2 className="card-title">Paste SMS or wallet alerts</h2>
          <Button variant="secondary" onClick={() => resync.mutate()} disabled={resync.isPending}>
            {resync.isPending ? 'Reprocessing...' : 'Reprocess saved messages'}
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
            aria-label="Messages to import"
            placeholder="One bank, UPI or card alert per line"
            {...pasteForm.register('messages')}
          />
          <div className="inline-actions">
            <Button type="submit" disabled={paste.isPending}>
              {paste.isPending ? 'Importing...' : 'Import messages'}
            </Button>
            {isIOS ? <Button variant="secondary" onClick={handleIOSPicker}>Import from iOS Files</Button> : null}
          </div>
        </form>
      </Card>

      <Card className="stack-md">
        <div className="flex-between">
          <div>
            <h2 className="card-title">Gmail mailbox</h2>
            <p className="muted">
              Read-only access. Sign-in tokens are stored encrypted; one-time codes and personal email are ignored.
            </p>
          </div>
          {rootStatus ? <Badge>{stateLabel(rootStatus.status)}</Badge> : null}
        </div>
        {statusQuery.isError ? <WidgetError what="the mailbox status" onRetry={() => statusQuery.refetch()} /> : null}
        <div className="inline-form">
          <Select aria-label="Household member" value={selectedPersonId} onChange={(e) => setSelectedPersonId(e.target.value)}>
            <option value="">Household default</option>
            {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Button onClick={() => connectOAuth.mutate()} disabled={connectOAuth.isPending}>
            {connectOAuth.isPending ? 'Redirecting...' : 'Connect Gmail'}
          </Button>
          {DEMO_AVAILABLE ? (
            <Button variant="secondary" aria-expanded={showDemo} onClick={() => setShowDemo((v) => !v)}>
              {showDemo ? 'Hide demo mailbox' : 'Try a demo mailbox'}
            </Button>
          ) : null}
        </div>
        {DEMO_AVAILABLE && showDemo ? (
          <div className="inline-form">
            <Input type="email" value={demoEmail} onChange={(e) => setDemoEmail(e.target.value)} aria-label="Demo mailbox email" />
            <Button variant="secondary" onClick={() => demoConnect.mutate()} disabled={demoConnect.isPending}>
              {demoConnect.isPending ? 'Connecting...' : 'Enable demo mailbox'}
            </Button>
          </div>
        ) : null}
        {connections.length > 0 ? (
          <ul className="connection-list">
            {connections.map((conn, idx) => (
              <li key={conn.id || idx} className="card-sub flex-between">
                <div className="connection-info">
                  <strong>{conn.providerAccountId || 'Gmail Account'}</strong>
                  <div className="muted">
                    {stateLabel(conn.status)} · Last sync: {formatDateTime(conn.lastSyncTime)}
                    {conn.syncPaused ? ' · Paused' : ''}
                  </div>
                  {conn.lastErrorMessage ? <div className="field-error">{conn.lastErrorMessage}</div> : null}
                </div>
                <div className="inline-actions">
                  {conn.status === 'NEEDS_REAUTH' ? (
                    <Button onClick={() => connectOAuth.mutate()}>Reconnect</Button>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => syncGmail.mutate({ connectionId: conn.id })}
                      disabled={syncGmail.isPending || conn.syncPaused}
                    >
                      Sync now
                    </Button>
                  )}
                  <ActionMenu
                    label={`More actions for ${conn.providerAccountId || 'Gmail Account'}`}
                    items={connectionActions(conn)}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <Link className="tx-link" to="/settings?section=integrations">
          PDF password vault and sync schedule
        </Link>
      </Card>

      <Card className="stack-md">
        <h2 className="card-title">Recent imports</h2>
        <div className="table-scroll">
          <DataTable
            rows={batches}
            columns={batchColumns}
            rowKey={(b) => b.key}
            rowLabel={(b) => sourceLabel(b.source)}
            caption="Recent import batches"
            noun="import batches"
            cap={Number.POSITIVE_INFINITY}
          />
        </div>
      </Card>

      <details className="advanced-panel">
        <summary>
          <ChevronDownIcon />
          Sync details and indexed documents
        </summary>
        <div className="stack-lg">
          <Card className="stack-md">
            <h2 className="card-title">Message sync</h2>
            {syncStats ? (
              <dl className="import-grid tabular stat-grid">
                <div className="card-sub"><dt className="metric-label">Raw messages</dt><dd>{syncStats.totalRawMessages}</dd></div>
                <div className="card-sub"><dt className="metric-label">Confirmed</dt><dd>{syncStats.confirmedTransactions}</dd></div>
                <div className="card-sub"><dt className="metric-label">Pending review</dt><dd>{syncStats.reviewTransactions}</dd></div>
                <div className="card-sub"><dt className="metric-label">Last sync</dt><dd>{formatDateTime(syncStats.lastSyncTime)}</dd></div>
              </dl>
            ) : syncStatsQuery.isError ? (
              <WidgetError what="sync details" onRetry={() => syncStatsQuery.refetch()} />
            ) : (
              <EmptyState message="No sync details yet." />
            )}
            {connections.filter((c) => c.historyId).map((c, idx) => (
              <p key={c.id || idx} className="muted">
                {c.providerAccountId || 'Gmail Account'}: history cursor #{c.historyId}
              </p>
            ))}
          </Card>

          <GmailTelemetryCard
            jobs={jobsQuery.data || []}
            emails={emailsQuery.data || []}
            attachments={attachmentsQuery.data || []}
          />

          <Card className="stack-md">
            <h2 className="card-title">Indexed documents ({(docsQuery.data || []).length})</h2>
            <div className="table-scroll">
              <DataTable
                rows={docs}
                columns={docColumns}
                rowKey={(d) => d.id}
                rowLabel={(d) => codeLabel(d.documentType)}
                caption="Indexed source documents"
                noun="statements or email receipts"
                cap={Number.POSITIVE_INFINITY}
              />
            </div>
          </Card>
        </div>
      </details>

      {disconnectTarget ? (
        <ConfirmDialog
          title={`Disconnect ${disconnectTarget.providerAccountId || 'this mailbox'}?`}
          description="Automatic syncing stops. Synced documents and confirmed transactions remain."
          confirmLabel="Disconnect"
          pending={disconnectMut.isPending}
          onCancel={() => setDisconnectTarget(null)}
          onConfirm={() => disconnectMut.mutate({ connectionId: disconnectTarget.id, purgeData: false })}
        />
      ) : null}
      {purgeTarget ? (
        <ConfirmDialog
          variant="danger"
          title={`Disconnect and purge ${purgeTarget.providerAccountId || 'this mailbox'}?`}
          description="Deletes its indexed source documents and search data. Confirmed transactions remain."
          confirmLabel="Disconnect and purge"
          pending={disconnectMut.isPending}
          onCancel={() => setPurgeTarget(null)}
          onConfirm={() => disconnectMut.mutate({ connectionId: purgeTarget.id, purgeData: true })}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
