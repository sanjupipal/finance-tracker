import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  type GmailSyncJobView,
  type TrackedAttachmentView,
  type TrackedEmailView,
} from '../../services/api/mailbox';
import { Amount } from '../../components/ui/Amount';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { Badge, StatusPill } from '../../components/ui/StatusPill';
import { TabPanel, Tabs } from '../../components/ui/Tabs';
import { codeLabel } from './labels';

interface Props {
  jobs: GmailSyncJobView[];
  emails: TrackedEmailView[];
  attachments: TrackedAttachmentView[];
}

const VAULT_PATH = '/settings?section=integrations';

const needsPassword = (a: TrackedAttachmentView) =>
  a.status === 'PASSWORD_REQUIRED' || a.status === 'PASSWORD_FAILED';

const status = (value: string) => <StatusPill status={value} label={codeLabel(value)} />;

const jobColumns: Array<Column<GmailSyncJobView>> = [
  { id: 'mode', header: 'Mode', cell: (j) => <Badge>{codeLabel(j.syncType)}</Badge> },
  { id: 'pages', header: 'Pages', align: 'end', cell: (j) => j.pagesFetched },
  { id: 'scanned', header: 'Scanned', align: 'end', cell: (j) => `${j.messagesProcessed}/${j.messagesDiscovered}` },
  { id: 'financial', header: 'Financial', align: 'end', cell: (j) => j.financialEmailsDetected },
  { id: 'attachments', header: 'Attachments', align: 'end', cell: (j) => `${j.attachmentsImported}/${j.attachmentsDetected}` },
  { id: 'imported', header: 'Imported', align: 'end', cell: (j) => j.transactionsCreated },
  { id: 'duplicates', header: 'Duplicates', align: 'end', cell: (j) => j.duplicateCount },
  { id: 'failed', header: 'Failed', align: 'end', cell: (j) => j.failedCount },
  { id: 'status', header: 'Status', cell: (j) => status(j.status) },
];

const attachmentColumns: Array<Column<TrackedAttachmentView>> = [
  { id: 'file', header: 'File', cell: (a) => <strong>{a.fileName}</strong> },
  { id: 'format', header: 'Format', cell: (a) => <Badge>{codeLabel(a.detectedFormat)}</Badge> },
  { id: 'bank', header: 'Bank', cell: (a) => a.detectedBank || '—' },
  { id: 'type', header: 'Type', cell: (a) => codeLabel(a.statementKind) },
  { id: 'status', header: 'Status', cell: (a) => status(a.status) },
  {
    id: 'details',
    header: 'Details',
    cell: (a) => (
      <span className="muted">
        {a.errorMessage || 'OK'}
        {needsPassword(a) ? (
          <>
            {' · '}
            <Link to={VAULT_PATH}>Set password</Link>
          </>
        ) : null}
      </span>
    ),
  },
];

const emailColumns: Array<Column<TrackedEmailView>> = [
  {
    id: 'subject',
    header: 'Subject and sender',
    cell: (e) => (
      <span className="tx-merchant">
        <strong>{e.subject || '(No subject)'}</strong>
        <span className="tx-meta">{e.senderDomain || e.senderAddress || '—'}</span>
      </span>
    ),
  },
  { id: 'notification', header: 'Notification', cell: (e) => <Badge>{codeLabel(e.notificationType)}</Badge> },
  { id: 'direction', header: 'Direction', cell: (e) => codeLabel(e.flowDirection) },
  { id: 'class', header: 'Economic class', cell: (e) => codeLabel(e.economicClass) },
  { id: 'amount', header: 'Amount', align: 'end', cell: (e) => <Amount value={e.extractedAmount} precision="paise" /> },
  { id: 'confidence', header: 'Confidence', cell: (e) => codeLabel(e.confidenceTier) },
  { id: 'status', header: 'Status', cell: (e) => status(e.processingStatus) },
];

type Tab = 'jobs' | 'attachments' | 'emails';

export function GmailTelemetryCard({ jobs, emails, attachments }: Props) {
  const [tab, setTab] = useState<Tab>('jobs');

  if (!jobs.length && !emails.length && !attachments.length) {
    return null;
  }

  const passwordBlockedCount = attachments.filter(needsPassword).length;

  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <h2 className="card-title">Gmail activity</h2>
          <p className="muted">Sync runs, statement PDF unlocks and how each email was classified.</p>
        </div>
        {passwordBlockedCount > 0 ? (
          <Link to={VAULT_PATH} className="btn btn-primary">
            {passwordBlockedCount === 1 ? 'Add 1 PDF password' : `Add ${passwordBlockedCount} PDF passwords`}
          </Link>
        ) : null}
      </div>

      <Tabs<Tab>
        idBase="gmail"
        label="Gmail activity"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'jobs', label: `Sync jobs (${jobs.length})` },
          { id: 'attachments', label: `Attachments (${attachments.length})` },
          { id: 'emails', label: `Classified emails (${emails.length})` },
        ]}
      />

      <TabPanel idBase="gmail" id={tab}>
        <div className="table-scroll">
          {tab === 'jobs' ? (
            <DataTable
              rows={jobs.slice(0, 8)}
              columns={jobColumns}
              rowKey={(j) => j.id}
              rowLabel={(j) => codeLabel(j.syncType)}
              caption="Gmail sync jobs"
              noun="sync jobs"
              cap={Number.POSITIVE_INFINITY}
            />
          ) : null}
          {tab === 'attachments' ? (
            <DataTable
              rows={attachments.slice(0, 15)}
              columns={attachmentColumns}
              rowKey={(a) => a.id}
              rowLabel={(a) => a.fileName}
              caption="Financial email attachments"
              noun="email attachments"
              cap={Number.POSITIVE_INFINITY}
            />
          ) : null}
          {tab === 'emails' ? (
            <DataTable
              rows={emails.slice(0, 20)}
              columns={emailColumns}
              rowKey={(e) => e.id}
              rowLabel={(e) => e.subject || 'email'}
              caption="Classified Gmail messages"
              noun="classified emails"
              cap={Number.POSITIVE_INFINITY}
            />
          ) : null}
        </div>
      </TabPanel>
    </Card>
  );
}
