import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  type GmailSyncJobView,
  type TrackedAttachmentView,
  type TrackedEmailView,
} from '../../services/api/mailbox';
import { Badge, Card, EmptyState, StatusPill } from '../../components/common/ui';
import { formatINR } from '../../utils/format';

interface Props {
  jobs: GmailSyncJobView[];
  emails: TrackedEmailView[];
  attachments: TrackedAttachmentView[];
}

export function GmailTelemetryCard({ jobs, emails, attachments }: Props) {
  const [tab, setTab] = useState<'jobs' | 'attachments' | 'emails'>('jobs');

  if (!jobs.length && !emails.length && !attachments.length) {
    return null;
  }

  const passwordBlockedCount = attachments.filter(
    (a) => a.status === 'PASSWORD_REQUIRED' || a.status === 'PASSWORD_FAILED',
  ).length;

  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <h2 className="card-title" style={{ marginBottom: '2px' }}>Gmail Intelligence & Attachment Activity</h2>
          <p className="muted">
            Tracks full & incremental <code>historyId</code> sync jobs, statement PDF unlocks, and multi-amount email classifications.
          </p>
        </div>
        {passwordBlockedCount > 0 ? (
          <Link to="/settings" className="btn btn-sm btn-primary">
            Configure {passwordBlockedCount} PDF Password(s) →
          </Link>
        ) : null}
      </div>

      <div className="pill-tabs">
        <button type="button" className={`pill-btn ${tab === 'jobs' ? 'active' : ''}`} onClick={() => setTab('jobs')}>
          Sync Jobs ({jobs.length})
        </button>
        <button type="button" className={`pill-btn ${tab === 'attachments' ? 'active' : ''}`} onClick={() => setTab('attachments')}>
          Attachments ({attachments.length})
        </button>
        <button type="button" className={`pill-btn ${tab === 'emails' ? 'active' : ''}`} onClick={() => setTab('emails')}>
          Classified Emails ({emails.length})
        </button>
      </div>

      {tab === 'jobs' ? (
        jobs.length ? (
          <div className="table-wrap tabular">
            <table>
              <thead>
                <tr>
                  <th>Mode</th><th>Pages</th><th>Scanned</th><th>Financial</th>
                  <th>Attachments</th><th>Imported Tx</th><th>Duplicates</th><th>Failed</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {jobs.slice(0, 8).map((j) => (
                  <tr key={j.id}>
                    <td><Badge>{j.syncType}</Badge></td>
                    <td>{j.pagesFetched}</td>
                    <td>{j.messagesProcessed}/{j.messagesDiscovered}</td>
                    <td>{j.financialEmailsDetected}</td>
                    <td>{j.attachmentsImported}/{j.attachmentsDetected}</td>
                    <td className="strong">{j.transactionsCreated}</td>
                    <td>{j.duplicateCount}</td>
                    <td>{j.failedCount}</td>
                    <td><StatusPill status={j.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState message="No sync jobs recorded yet." />
      ) : null}

      {tab === 'attachments' ? (
        attachments.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>File</th><th>Format</th><th>Bank</th><th>Type</th><th>Status</th><th>Details</th></tr>
              </thead>
              <tbody>
                {attachments.slice(0, 15).map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.fileName}</strong></td>
                    <td><Badge>{a.detectedFormat || '—'}</Badge></td>
                    <td>{a.detectedBank || '—'}</td>
                    <td>{a.statementKind || '—'}</td>
                    <td><StatusPill status={a.status} /></td>
                    <td className="muted">
                      {a.errorMessage || 'OK'}
                      {(a.status === 'PASSWORD_REQUIRED' || a.status === 'PASSWORD_FAILED') ? (
                        <> · <Link to="/settings">Set Password</Link></>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState message="No financial email attachments processed yet." />
      ) : null}

      {tab === 'emails' ? (
        emails.length ? (
          <div className="table-wrap tabular">
            <table>
              <thead>
                <tr>
                  <th>Subject / Sender</th><th>Notification</th><th>Direction</th>
                  <th>Economic Class</th><th>Amount</th><th>Confidence</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {emails.slice(0, 20).map((e) => (
                  <tr key={e.id}>
                    <td>
                      <strong>{e.subject || '(No Subject)'}</strong>
                      <div className="muted">{e.senderDomain || e.senderAddress || '—'}</div>
                    </td>
                    <td><Badge>{e.notificationType || '—'}</Badge></td>
                    <td>{e.flowDirection || '—'}</td>
                    <td>{e.economicClass || '—'}</td>
                    <td className="strong">{e.extractedAmount != null ? formatINR(e.extractedAmount) : '—'}</td>
                    <td>{e.confidenceTier || '—'}</td>
                    <td><StatusPill status={e.processingStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState message="No classified Gmail messages yet." />
      ) : null}
    </Card>
  );
}
