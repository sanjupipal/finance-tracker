import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  exportBackupWithManifest,
  fetchDiagnostics,
  fetchStorageOverview,
  previewBackupRestore,
  purgeOldAttachments,
  restoreBackupManifested,
  type RestorePreview,
} from '../../../services/api/settingsCenter';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { InlineAlert } from '../../../components/ui/Feedback';
import { StatusPill } from '../../../components/ui/StatusPill';
import { FormField, Input } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { PermissionGuard } from '../../../security/PermissionGuard';
import { keyLabel } from '../formatting';

interface Props {
  mode: 'backup' | 'diagnostics';
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

/** Each choice names the export keys it asks for; the server ignores any other name. */
const EXPORT_CHOICES = [
  { id: 'transactions', label: 'Transactions, split lines and tags', keys: ['transactions', 'transaction_splits', 'tags', 'transaction_tags'] },
  { id: 'accounts', label: 'Accounts', keys: ['accounts'] },
  { id: 'credit_cards', label: 'Credit cards', keys: ['credit_cards'] },
  { id: 'budgets', label: 'Budgets', keys: ['budgets'] },
  { id: 'bills', label: 'Bills and subscriptions', keys: ['bills'] },
  { id: 'goals', label: 'Goals', keys: ['goals'] },
  { id: 'investments', label: 'Investments', keys: ['investments'] },
  { id: 'merchant_rules', label: 'Merchant rules', keys: ['merchant_rules'] },
  { id: 'persons', label: 'Household members', keys: ['persons'] },
  { id: 'categories', label: 'Categories', keys: ['categories'] },
];

/** Export keys a restore reads past. Only `transactions` is ever written back. */
const NOT_RESTORED_LABELS: Readonly<Record<string, string>> = {
  transaction_splits: 'split lines',
  tags: 'tags',
  transaction_tags: 'tag links',
  accounts: 'accounts',
  credit_cards: 'credit cards',
  budgets: 'budgets',
  bills: 'bills',
  goals: 'goals',
  investments: 'investments',
  merchant_rules: 'merchant rules',
  persons: 'household members',
  categories: 'categories',
};

function leftOut(payload: Record<string, unknown> | null): string[] {
  return Object.entries(NOT_RESTORED_LABELS).flatMap(([key, label]) => {
    const rows = payload?.[key];
    return Array.isArray(rows) && rows.length > 0 ? [`${label} (${rows.length})`] : [];
  });
}

export function BackupAndDiagnosticsSection({ mode, onNotify }: Props) {
  const client = useQueryClient();
  const [selected, setSelected] = useState<string[]>(EXPORT_CHOICES.map((c) => c.id));
  const [restorePayload, setRestorePayload] = useState<Record<string, unknown> | null>(null);
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [purgeDays, setPurgeDays] = useState(365);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);

  const storageQuery = useQuery({
    queryKey: ['settings-storage'],
    queryFn: fetchStorageOverview,
    enabled: mode === 'backup',
  });
  const diagQuery = useQuery({
    queryKey: ['settings-diagnostics'],
    queryFn: fetchDiagnostics,
    enabled: mode === 'diagnostics',
  });

  const exportMut = useMutation({
    mutationFn: () => exportBackupWithManifest(EXPORT_CHOICES.filter((c) => selected.includes(c.id)).flatMap((c) => c.keys)),
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finance-tracker-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Export downloaded. It is not a full backup: only transactions can be restored from it.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const previewMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => previewBackupRestore(payload),
    onSuccess: (res) => setPreview(res),
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const restoreMut = useMutation({
    mutationFn: () => restoreBackupManifested(restorePayload!, 'MERGE'),
    onSuccess: async (res) => {
      setConfirmRestore(false);
      setRestorePayload(null);
      setPreview(null);
      await client.invalidateQueries();
      onNotify(`Restore complete: ${res.imported} transaction(s) added, ${res.skipped} skipped.`);
    },
    onError: (e: Error) => {
      setConfirmRestore(false);
      onNotify(e.message, 'error');
    },
  });

  const purgeMut = useMutation({
    mutationFn: () => purgeOldAttachments(purgeDays),
    onSuccess: async (res) => {
      setConfirmPurge(false);
      await client.invalidateQueries({ queryKey: ['settings-storage'] });
      onNotify(`Purged ${res.removed} attachment(s) older than ${res.olderThanDays} days.`);
    },
    onError: (e: Error) => {
      setConfirmPurge(false);
      onNotify(e.message, 'error');
    },
  });

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        setRestorePayload(parsed);
        previewMut.mutate(parsed);
      } catch {
        onNotify('Invalid JSON file selected.', 'error');
      }
    };
    reader.readAsText(file);
  };

  if (mode === 'diagnostics') {
    const diag = diagQuery.data || {};
    const downloadDiag = () => {
      const blob = new Blob([JSON.stringify(diag, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finance-tracker-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Sanitized diagnostics report downloaded.');
    };

    return (
      <SectionCard
        title="System information and sanitized diagnostics"
        subtitle="Reports active configuration and table metrics without exposing secrets, keys, OAuth tokens, or passwords."
        right={<Button variant="secondary" onClick={downloadDiag}>Download diagnostics</Button>}
      >
        <div className="grid-3">
          {Object.entries(diag).map(([k, v]) => (
            <div key={k} className="settings-tile">
              <div className="eyebrow">{keyLabel(k)}</div>
              <div className="strong tabular">{typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}</div>
            </div>
          ))}
        </div>
      </SectionCard>
    );
  }

  const storage = storageQuery.data || {};
  const ignored = leftOut(restorePayload);
  return (
    <div className="stack-md">
      <SectionCard
        title="Export data"
        subtitle="A checksummed JSON copy of the records you select. It is not a full backup: restoring it adds back transactions only."
      >
        <div className="inline-actions settings-card-head">
          {EXPORT_CHOICES.map((choice) => (
            <label key={choice.id} className="chip-check">
              <input
                type="checkbox"
                checked={selected.includes(choice.id)}
                onChange={(e) => setSelected((prev) =>
                  e.target.checked ? [...prev, choice.id] : prev.filter((x) => x !== choice.id),
                )}
              />
              <span>{choice.label}</span>
            </label>
          ))}
        </div>
        <div className="stack-sm settings-card-head">
          <p className="settings-note">
            <strong>Never in the file:</strong> preferences and notification settings, sign-in accounts and passwords,
            the Gmail connection, PDF passwords, statement files and email evidence, import history, assistant chats and
            security logs.
          </p>
          <p className="settings-note muted">
            Categories, tags and merchant rules are shared lists. Everything else covers only records owned by your
            account.
          </p>
          {selected.length > 0 && !selected.includes('transactions') ? (
            <InlineAlert variant="warning">
              A file without transactions cannot be restored. It is only a copy for reference.
            </InlineAlert>
          ) : null}
        </div>
        <Button onClick={() => exportMut.mutate()} disabled={selected.length === 0 || exportMut.isPending}>
          {exportMut.isPending ? 'Preparing...' : 'Download export'}
        </Button>
      </SectionCard>

      <SectionCard
        title="Restore transactions"
        subtitle="Adds transactions from an export file. The file is checked and previewed before anything changes."
      >
        <div className="stack-sm settings-card-head">
          <p className="settings-note">
            <strong>Only transactions are restored.</strong> Accounts, cards, budgets, bills, goals, investments, merchant
            rules, members, categories, split lines and tags in the file are not.
          </p>
          <p className="settings-note muted">
            Transactions already in the ledger are skipped, as are any whose category, member or account no longer exists.
          </p>
        </div>
        <div className="inline-actions">
          <input
            className="field"
            type="file"
            accept="application/json"
            aria-label="Restore JSON file"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
        </div>

        {preview ? (
          <div className="settings-tile settings-actions">
            <div className="inline-actions">
              <StatusPill
                status={preview.valid ? 'OK' : 'ERROR'}
                label={`Schema ${preview.schemaVersion}: ${preview.valid ? 'Valid' : 'Invalid'}`}
              />
            </div>
            <div className="muted">
              Transactions in file: {preview.transactionsTotal} · Not yet in the ledger: {preview.transactionsReadyToImport} · Already there: {preview.duplicateOrExisting} · Invalid: {preview.invalidRows}
            </div>
            {ignored.length > 0 ? <div className="muted">In the file but not restored: {ignored.join(', ')}.</div> : null}
            {preview.errors?.length ? (
              <div className="field-error">
                Errors: {preview.errors.join(' | ')}
              </div>
            ) : null}
            <PermissionGuard permission="backup.manage">
              <div className="inline-actions settings-actions">
                <Button disabled={!preview.valid || restoreMut.isPending} onClick={() => setConfirmRestore(true)}>
                  Restore transactions
                </Button>
              </div>
            </PermissionGuard>
          </div>
        ) : null}
      </SectionCard>

      <SectionCard title="Storage and cleanup" subtitle="Record counts, and removal of old email attachments">
        <div className="grid-4 settings-card-head">
          {Object.entries(storage).map(([k, v]) => (
            <div key={k} className="settings-tile">
              <div className="eyebrow">{keyLabel(k)}</div>
              <div className="strong tabular">{String(v)}</div>
            </div>
          ))}
        </div>
        <div className="inline-actions">
          <FormField label="Purge email attachments older than (days, ≥30)">
            <Input
              aria-label="Purge days"
              type="number"
              min={30}
              max={3650}
              value={purgeDays}
              onChange={(e) => setPurgeDays(Number(e.target.value) || 365)}
            />
          </FormField>
          <PermissionGuard permission="backup.manage">
            <div className="settings-align-end">
              <Button
                variant="danger-ghost"
                disabled={purgeMut.isPending || purgeDays < 30}
                onClick={() => setConfirmPurge(true)}
              >
                {purgeMut.isPending ? 'Purging...' : 'Purge aged attachments'}
              </Button>
            </div>
          </PermissionGuard>
        </div>
      </SectionCard>

      {confirmRestore ? (
        <ConfirmDialog
          title="Restore transactions only?"
          description={`Adds up to ${preview?.transactionsReadyToImport ?? 0} transaction(s) from this file. Accounts, budgets, goals, other records, split lines and tags are not restored. If anything fails, nothing is changed.`}
          confirmLabel="Restore transactions"
          onConfirm={() => restoreMut.mutate()}
          onCancel={() => setConfirmRestore(false)}
        />
      ) : null}
      {confirmPurge ? (
        <ConfirmDialog
          variant="danger"
          title={`Delete email attachments older than ${purgeDays} days?`}
          description="The stored attachment files are removed and cannot be recovered."
          confirmLabel="Purge attachments"
          pending={purgeMut.isPending}
          onConfirm={() => purgeMut.mutate()}
          onCancel={() => setConfirmPurge(false)}
        />
      ) : null}
    </div>
  );
}
