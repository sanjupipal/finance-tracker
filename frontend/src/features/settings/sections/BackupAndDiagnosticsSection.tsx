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
import { StatusPill } from '../../../components/ui/StatusPill';
import { FormField, Input } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { PermissionGuard } from '../../../security/PermissionGuard';
import { humanize, keyLabel } from '../formatting';

interface Props {
  mode: 'backup' | 'diagnostics';
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const BACKUP_MODULES = ['transactions', 'accounts', 'rules', 'budgets', 'goals', 'preferences'];

export function BackupAndDiagnosticsSection({ mode, onNotify }: Props) {
  const client = useQueryClient();
  const [selectedModules, setSelectedModules] = useState<string[]>(BACKUP_MODULES);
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
    mutationFn: () => exportBackupWithManifest(selectedModules),
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finance-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Backup downloaded. Sign-in tokens and PDF passwords are not included.');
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
      onNotify(`Restore complete: ${res.imported} imported, ${res.skipped} skipped.`);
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
        title="System Information & Sanitized Diagnostics"
        subtitle="Reports active configuration and table metrics without exposing secrets, keys, OAuth tokens, or passwords."
        right={<Button variant="secondary" onClick={downloadDiag}>Download Diagnostics</Button>}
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
  return (
    <div className="stack-md">
      <SectionCard
        title="Export a backup"
        subtitle="A checksummed JSON file of the parts you select. Sign-in tokens and PDF passwords are never exported."
      >
        <div className="inline-actions settings-card-head">
          {BACKUP_MODULES.map((m) => (
            <label key={m} className="chip-check">
              <input
                type="checkbox"
                checked={selectedModules.includes(m)}
                onChange={(e) => setSelectedModules((prev) =>
                  e.target.checked ? [...prev, m] : prev.filter((x) => x !== m),
                )}
              />
              <span>{humanize(m)}</span>
            </label>
          ))}
        </div>
        <Button onClick={() => exportMut.mutate()} disabled={selectedModules.length === 0 || exportMut.isPending}>
          {exportMut.isPending ? 'Preparing...' : 'Download backup'}
        </Button>
      </SectionCard>

      <SectionCard
        title="Restore a backup"
        subtitle="Choose a backup file. It is checked and previewed before anything changes."
      >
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
              Total: {preview.transactionsTotal} · Ready to import: {preview.transactionsReadyToImport} · Existing/Duplicate: {preview.duplicateOrExisting} · Invalid: {preview.invalidRows}
            </div>
            {preview.errors?.length ? (
              <div className="field-error">
                Errors: {preview.errors.join(' | ')}
              </div>
            ) : null}
            <PermissionGuard permission="backup.manage">
              <div className="inline-actions settings-actions">
                <Button disabled={!preview.valid || restoreMut.isPending} onClick={() => setConfirmRestore(true)}>
                  Restore data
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
          <FormField label="Purge Email Attachments Older Than (Days, ≥30)">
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
                {purgeMut.isPending ? 'Purging...' : 'Purge Aged Attachments'}
              </Button>
            </div>
          </PermissionGuard>
        </div>
      </SectionCard>

      {confirmRestore ? (
        <ConfirmDialog
          title="Apply validated backup restore?"
          description="Adds the previewed records. Existing records are skipped, and if anything fails nothing is changed."
          confirmLabel="Restore Data"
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
