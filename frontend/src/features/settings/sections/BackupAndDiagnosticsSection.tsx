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
import { Button, ConfirmDialog, StatusPill } from '../../../components/common/ui';
import { FormField, Input } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { PermissionGuard } from '../../../security/PermissionGuard';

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
      onNotify('Manifested backup downloaded (OAuth tokens & PDF vault secrets excluded).');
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
      await client.invalidateQueries({ queryKey: ['settings-storage'] });
      onNotify(`Purged ${res.removed} attachment(s) older than ${res.olderThanDays} days.`);
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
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
        right={<Button size="sm" variant="ghost" onClick={downloadDiag}>Download Diagnostics</Button>}
      >
        <div className="grid-3">
          {Object.entries(diag).map(([k, v]) => (
            <div key={k} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="eyebrow">{k}</div>
              <div className="strong tabular" style={{ marginTop: 4 }}>{String(v)}</div>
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
        title="Selective Manifested Backup Export"
        subtitle="Generates SHA-256 checksummed JSON across selected modules. OAuth tokens and encrypted PDF passwords are never exported."
      >
        <div className="inline-actions" style={{ marginBottom: 14 }}>
          {BACKUP_MODULES.map((m) => (
            <label key={m} className="chip-check">
              <input
                type="checkbox"
                checked={selectedModules.includes(m)}
                onChange={(e) => setSelectedModules((prev) =>
                  e.target.checked ? [...prev, m] : prev.filter((x) => x !== m),
                )}
              />
              <span>{m}</span>
            </label>
          ))}
        </div>
        <Button onClick={() => exportMut.mutate()} disabled={selectedModules.length === 0 || exportMut.isPending}>
          {exportMut.isPending ? 'Preparing Manifest...' : 'Download SHA-256 Backup'}
        </Button>
      </SectionCard>

      <SectionCard
        title="Validated Backup Restore (Dry-Run Preview First)"
        subtitle="Select a JSON backup to validate schema and checksum integrity before modifying household data."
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
          <div style={{ marginTop: 14, padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
            <div className="inline-actions" style={{ marginBottom: 8 }}>
              <StatusPill
                status={preview.valid ? 'OK' : 'ERROR'}
                label={`Schema ${preview.schemaVersion}: ${preview.valid ? 'VALID' : 'INVALID'}`}
              />
            </div>
            <div className="muted">
              Total: {preview.transactionsTotal} · Ready to import: {preview.transactionsReadyToImport} · Existing/Duplicate: {preview.duplicateOrExisting} · Invalid: {preview.invalidRows}
            </div>
            {preview.errors?.length ? (
              <div style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 6 }}>
                Errors: {preview.errors.join(' | ')}
              </div>
            ) : null}
            <PermissionGuard permission="backup.manage">
              <div className="inline-actions" style={{ marginTop: 12 }}>
                <Button disabled={!preview.valid || restoreMut.isPending} onClick={() => setConfirmRestore(true)}>
                  Execute Transactional Merge Restore
                </Button>
              </div>
            </PermissionGuard>
          </div>
        ) : null}
      </SectionCard>

      <SectionCard title="Storage Usage & Retention Cleanup" subtitle="Inspect local database records and safely purge aged email attachments">
        <div className="grid-4" style={{ marginBottom: 14 }}>
          {Object.entries(storage).map(([k, v]) => (
            <div key={k} style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="eyebrow">{k}</div>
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
            <div style={{ alignSelf: 'end' }}>
              <Button
                variant="danger"
                disabled={purgeMut.isPending || purgeDays < 30}
                onClick={() => purgeMut.mutate()}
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
          description="Runs inside a single ACID transaction with rollback on error. Duplicate IDs/hashes are skipped safely."
          confirmLabel="Restore Data"
          onConfirm={() => restoreMut.mutate()}
          onCancel={() => setConfirmRestore(false)}
        />
      ) : null}
    </div>
  );
}
