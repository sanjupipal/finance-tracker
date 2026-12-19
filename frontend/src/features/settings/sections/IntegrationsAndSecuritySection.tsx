import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearRagChunks,
  fetchHouseholdPreferences,
  fetchSecurityEvents,
  saveHouseholdPreferences,
  type HouseholdPreferences,
} from '../../../services/api/settingsCenter';
import {
  getGoogleAuthUrl,
  getMailboxStatus,
  pauseMailbox,
  retryMailboxFailed,
  syncMailbox,
} from '../../../services/api/mailbox';
import { BankPasswordsCard } from '../BankPasswordsCard';
import { PermissionGuard } from '../../../security/PermissionGuard';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { StatusPill } from '../../../components/ui/StatusPill';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import type { Person } from '../../../types/domain';
import { formatTimestamp, humanize } from '../formatting';

interface Props {
  mode: 'integrations' | 'security-events';
  persons: Person[];
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function IntegrationsAndSecuritySection({ mode, persons, onNotify }: Props) {
  const client = useQueryClient();
  const prefsQuery = useQuery({ queryKey: ['settings-household-prefs'], queryFn: fetchHouseholdPreferences });
  const mailboxQuery = useQuery({
    queryKey: ['mailbox-status'],
    queryFn: () => getMailboxStatus('GMAIL'),
    enabled: mode === 'integrations',
  });
  const secEventsQuery = useQuery({
    queryKey: ['settings-security-events'],
    queryFn: fetchSecurityEvents,
    enabled: mode === 'security-events',
  });

  const [draft, setDraft] = useState<HouseholdPreferences | null>(null);
  const [confirmClearRag, setConfirmClearRag] = useState(false);

  useEffect(() => {
    if (prefsQuery.data) setDraft(prefsQuery.data);
  }, [prefsQuery.data]);

  const saveMut = useMutation({
    mutationFn: (payload: HouseholdPreferences) => saveHouseholdPreferences(payload),
    onSuccess: async (saved) => {
      setDraft(saved);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['settings-household-prefs'] }),
        client.invalidateQueries({ queryKey: ['settings-overview'] }),
      ]);
      onNotify('Settings saved.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const syncMut = useMutation({
    mutationFn: () => syncMailbox('GMAIL'),
    onSuccess: async (res) => {
      await client.invalidateQueries({ queryKey: ['mailbox-status'] });
      onNotify(`Gmail sync completed: ${res.imported ?? 0} imported, ${res.statementsProcessed} statements.`);
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const pauseMut = useMutation({
    mutationFn: (paused: boolean) => pauseMailbox('GMAIL', paused),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['mailbox-status'] });
      onNotify('Gmail sync state updated.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const retryMut = useMutation({
    mutationFn: () => retryMailboxFailed('GMAIL'),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['mailbox-status'] });
      onNotify('Retried failed Gmail messages.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const clearRagMut = useMutation({
    mutationFn: () => clearRagChunks(),
    onSuccess: async () => {
      setConfirmClearRag(false);
      await client.invalidateQueries({ queryKey: ['settings-security-events'] });
      onNotify('Document search index cleared.');
    },
    onError: (e: Error) => {
      setConfirmClearRag(false);
      onNotify(e.message, 'error');
    },
  });

  const startReconnect = async () => {
    try {
      const { authUrl } = await getGoogleAuthUrl();
      window.location.href = authUrl;
    } catch (e) {
      onNotify((e as Error).message, 'error');
    }
  };

  if (!draft) return <SectionCard title="Loading"><p className="muted">Loading settings...</p></SectionCard>;
  const dirty = prefsQuery.data ? JSON.stringify(draft) !== JSON.stringify(prefsQuery.data) : false;

  if (mode === 'integrations') {
    const mb = mailboxQuery.data;
    return (
      <div className="stack-md">
        <SectionCard
          title="Gmail Integration & Sync Policy"
          subtitle="OAuth tokens are encrypted at rest with AES-256-GCM and never exposed to the browser."
          right={
            <StatusPill
              status={mb?.connected ? (mb.syncPaused ? 'PAUSED' : mb.status || 'CONNECTED') : 'DISCONNECTED'}
            />
          }
        >
          <div className="flex-between settings-card-head">
            <div>
              <div className="strong">{mb?.providerAccountId || 'No Gmail account authorized'}</div>
              <div className="muted">
                Last sync: {mb?.lastSyncTime ? formatTimestamp(mb.lastSyncTime) : 'Never'} · Messages tracked: {mb?.totalSyncedMessages ?? 0}
                {mb?.lastErrorMessage ? ` · Last note: ${mb.lastErrorMessage}` : ''}
              </div>
            </div>
            <div className="inline-actions">
              <Button size="sm" onClick={() => syncMut.mutate()} disabled={!mb?.connected || syncMut.isPending}>
                Sync Now
              </Button>
              {mb?.connected ? (
                <Button size="sm" variant="secondary" onClick={() => pauseMut.mutate(!mb.syncPaused)}>
                  {mb.syncPaused ? 'Resume Sync' : 'Pause Sync'}
                </Button>
              ) : null}
              <Button size="sm" variant="secondary" onClick={() => retryMut.mutate()} disabled={!mb?.connected}>
                Retry Failed
              </Button>
              <Button size="sm" variant="secondary" onClick={startReconnect}>
                {mb?.connected ? 'Reconnect OAuth' : 'Connect Gmail'}
              </Button>
            </div>
          </div>

          <div className="form-grid">
            <FormField label="Sync Cadence">
              <Select
                aria-label="Sync Cadence"
                value={String(draft.gmailSyncFrequencyMinutes)}
                onChange={(e) => setDraft({ ...draft, gmailSyncFrequencyMinutes: Number(e.target.value) })}
              >
                <option value="15">Every 15 minutes</option>
                <option value="60">Hourly</option>
                <option value="360">Every 6 hours</option>
                <option value="1440">Daily</option>
              </Select>
            </FormField>
            <div className="inline-actions settings-align-end">
              <label className="chip-check">
                <input
                  type="checkbox"
                  checked={draft.gmailFinancialFilterEnabled}
                  onChange={(e) => setDraft({ ...draft, gmailFinancialFilterEnabled: e.target.checked })}
                />
                <span>Financial sender filter only</span>
              </label>
              <label className="chip-check">
                <input
                  type="checkbox"
                  checked={draft.gmailAttachmentsEnabled}
                  onChange={(e) => setDraft({ ...draft, gmailAttachmentsEnabled: e.target.checked })}
                />
                <span>Process PDF/CSV attachments</span>
              </label>
            </div>
          </div>

          {dirty ? (
            <div className="inline-actions settings-actions">
              <Button onClick={() => saveMut.mutate(draft)} disabled={saveMut.isPending}>Save Gmail Policy</Button>
              <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button>
            </div>
          ) : null}
        </SectionCard>

        <PermissionGuard permission="bank-passwords.manage">
          <BankPasswordsCard persons={persons} onNotify={onNotify} />
        </PermissionGuard>

        <SectionCard title="Connector Registry" subtitle="Which ways of bringing in data are available now">
          <div className="grid-3">
            {[
              { name: 'Gmail Financial Sync', status: mb?.connected ? 'CONNECTED' : 'AVAILABLE', note: 'Google Workspace OAuth + PDF attachment ingestion' },
              { name: 'Bank Statement Upload', status: 'ACTIVE', note: 'PDF, CSV, XLSX, OFX, MT940, CAMT.053' },
              { name: 'RBI Account Aggregator', status: 'PLANNED', note: 'Future Setu/Finvu AA connector (not yet active)' },
            ].map((c) => (
              <div key={c.name} className="settings-tile">
                <div className="flex-between">
                  <strong>{c.name}</strong>
                  <StatusPill status={c.status} />
                </div>
                <div className="muted">{c.note}</div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    );
  }

  const events = secEventsQuery.data || [];
  return (
    <div className="stack-md">
      <SectionCard
        title="Security, Privacy & Retention Controls"
        subtitle="Encryption keys stay on the server and are never sent to your browser."
      >
        <div className="form-grid">
          <FormField label="Email Evidence Retention (days)">
            <Input
              aria-label="Email Evidence Retention"
              type="number"
              min={30}
              max={3650}
              value={draft.emailRetentionDays}
              onChange={(e) => setDraft({ ...draft, emailRetentionDays: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Attachment Retention (days)">
            <Input
              aria-label="Attachment Retention"
              type="number"
              min={30}
              max={3650}
              value={draft.attachmentRetentionDays}
              onChange={(e) => setDraft({ ...draft, attachmentRetentionDays: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="AI Chat History Retention (days)">
            <Input
              aria-label="AI Chat History Retention"
              type="number"
              min={7}
              max={3650}
              value={draft.aiHistoryRetentionDays}
              onChange={(e) => setDraft({ ...draft, aiHistoryRetentionDays: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Idle Session Notice (min)">
            <Input
              aria-label="Idle Session Notice"
              type="number"
              min={5}
              max={1440}
              value={draft.sessionTimeoutMinutes}
              onChange={(e) => setDraft({ ...draft, sessionTimeoutMinutes: Number(e.target.value) })}
            />
          </FormField>
        </div>

        <div className="inline-actions settings-actions">
          <label className="chip-check">
            <input
              type="checkbox"
              checked={draft.requireConfirmDestructive}
              onChange={(e) => setDraft({ ...draft, requireConfirmDestructive: e.target.checked })}
            />
            <span>Require confirmation dialogs on destructive actions</span>
          </label>
          <label className="chip-check">
            <input
              type="checkbox"
              checked={draft.aiMaskSensitiveFields}
              onChange={(e) => setDraft({ ...draft, aiMaskSensitiveFields: e.target.checked })}
            />
            <span>Hide account and card numbers from AI</span>
          </label>
        </div>

        <div className="inline-actions settings-actions">
          <Button onClick={() => saveMut.mutate(draft)} disabled={saveMut.isPending || !dirty}>
            {saveMut.isPending ? 'Saving...' : 'Save Security Policy'}
          </Button>
          {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
          <PermissionGuard permission="rag.manage">
            <Button variant="danger-ghost" onClick={() => setConfirmClearRag(true)}>Clear search index</Button>
          </PermissionGuard>
        </div>
      </SectionCard>

      <SectionCard title="Recent Security Audit Log" subtitle="Password vault access, sign-in connections, backups and search index changes">
        {events.length === 0 ? (
          <p className="muted">No security audit events recorded yet.</p>
        ) : (
          <div className="table-wrap table-stack">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Resource</th>
                  <th>Outcome</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {events.slice(0, 15).map((ev) => (
                  <tr key={ev.id}>
                    <td data-label="Time" className="muted">{formatTimestamp(ev.createdAt)}</td>
                    <td data-label="Event" className="strong">{humanize(ev.eventType)}</td>
                    <td data-label="Resource">{humanize(ev.resourceType)}</td>
                    <td data-label="Outcome">
                      <StatusPill status={ev.outcome} />
                    </td>
                    <td data-label="Details" className="muted">{ev.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {confirmClearRag ? (
        <ConfirmDialog
          variant="danger"
          title="Clear the document search index?"
          description="Removes indexed document text. Your ledger is not changed, and you can reindex at any time."
          confirmLabel="Clear index"
          onConfirm={() => clearRagMut.mutate()}
          onCancel={() => setConfirmClearRag(false)}
        />
      ) : null}
    </div>
  );
}
