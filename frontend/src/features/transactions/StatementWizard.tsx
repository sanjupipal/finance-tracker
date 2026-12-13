import { useRef, useState, type DragEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  confirmStatement,
  deleteStatement,
  updateStatementMetadata,
  updateStatementRow,
  uploadStatement,
  type ConfirmResult,
  type StatementDetail,
} from '../../services/api/statements';
import { listAccounts, listCategories, listPersons } from '../../services/api/transactions';
import { ApiError } from '../../services/http/client';
import { Button, Card, Toast } from '../../components/common/ui';
import { Input, Select } from '../../components/common/FormInput';
import { useAssistant } from '../../context/AssistantContext';
import { useToast } from '../../hooks';
import {
  BANK_OPTIONS,
  CompletionSummaryCard,
  DetectionStepCard,
  PreviewRowsTable,
  ReconciliationCard,
  type RowFilter,
} from './StatementWizardParts';

const ACCEPT = '.pdf,.csv,.tsv,.xls,.xlsx,.ofx,.qfx,.mt940,.sta,.xml,.txt,.eml';

export function StatementWizard({ onImported }: { onImported: () => Promise<void> }) {
  const navigate = useNavigate();
  const { openAssistantWithPrompt } = useAssistant();
  const { toast, show, clear } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [kindHint, setKindHint] = useState('');
  const [bankHint, setBankHint] = useState('');
  const [allowOcr, setAllowOcr] = useState(true);
  const [allowAiFallback, setAllowAiFallback] = useState(false);

  const [stagedList, setStagedList] = useState<StatementDetail[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [filter, setFilter] = useState<RowFilter>('ALL');
  const [ackMap, setAckMap] = useState<Record<string, boolean>>({});
  const [updateBalance, setUpdateBalance] = useState(false);
  const [updateCardDues, setUpdateCardDues] = useState(true);
  const [completed, setCompleted] = useState<ConfirmResult | null>(null);

  const [lockedQueue, setLockedQueue] = useState<File[]>([]);
  const lockedFile = lockedQueue[0] || null;
  const [pdfPassword, setPdfPassword] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: listAccounts });
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: listCategories });
  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons });

  const active = stagedList[activeIdx] || null;
  const ackMismatch = active ? Boolean(ackMap[active.statement.id]) : false;

  const uploadBatch = useMutation({
    mutationFn: async (files: File[]) => {
      const results: StatementDetail[] = [];
      const locked: File[] = [];
      for (const f of files) {
        try {
          results.push(await uploadStatement(f, {
            bankHint: bankHint || undefined,
            kindHint: kindHint || undefined,
            allowOcr,
            allowAiFallback,
          }));
        } catch (err) {
          if (err instanceof ApiError && err.status === 422 && err.details?.includes('PDF_PASSWORD')) {
            locked.push(f);
          } else {
            throw err;
          }
        }
      }
      return { results, locked };
    },
    onSuccess: ({ results, locked }) => {
      if (locked.length > 0) {
        setLockedQueue((prev) => [...prev, ...locked]);
        setPdfPassword('');
      }
      if (results.length > 0) {
        setStagedList((prev) => [...prev, ...results]);
        setActiveIdx(stagedList.length);
        setQueuedFiles([]);
        setCompleted(null);
        show(`Parsed ${results.length} statement(s) into interactive preview.`);
      }
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const unlockMut = useMutation({
    mutationFn: ({ file, password }: { file: File; password: string }) =>
      uploadStatement(file, {
        password,
        bankHint: bankHint || undefined,
        kindHint: kindHint || undefined,
        allowOcr,
        allowAiFallback,
      }),
    onSuccess: (res) => {
      setLockedQueue((prev) => prev.slice(1));
      setPdfPassword('');
      setStagedList((prev) => [...prev, res]);
      setActiveIdx(stagedList.length);
      show('Unlocked and extracted statement for preview.');
    },
    onError: (err: Error) => {
      setPdfPassword('');
      show(err.message, 'error');
    },
  });

  const replaceActive = (updated: StatementDetail) => {
    setStagedList((prev) => prev.map((item, i) => (i === activeIdx ? updated : item)));
  };

  const patchMetaMut = useMutation({
    mutationFn: (patch: Record<string, string>) =>
      updateStatementMetadata(active!.statement.id, patch),
    onSuccess: (updated) => { replaceActive(updated); show('Statement metadata & dedup refreshed.'); },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const patchRowMut = useMutation({
    mutationFn: ({ rowId, patch }: { rowId: string; patch: Record<string, unknown> }) =>
      updateStatementRow(active!.statement.id, rowId, patch),
    onSuccess: replaceActive,
    onError: (err: Error) => show(err.message, 'error'),
  });

  const confirmMut = useMutation({
    mutationFn: () =>
      confirmStatement(active!.statement.id, {
        targetAccountId: active!.statement.targetAccountId || undefined,
        targetPersonId: active!.statement.targetPersonId || undefined,
        acknowledgeReconciliationMismatch: ackMismatch,
        updateAccountBalance: updateBalance,
        updateCardDues,
      }),
    onSuccess: async (res) => {
      setCompleted(res);
      setAckMap((prev) => {
        const next = { ...prev };
        delete next[res.statementId];
        return next;
      });
      setStagedList((prev) => prev.filter((_, i) => i !== activeIdx));
      setActiveIdx(0);
      await onImported();
      show(`Imported ${res.importedConfirmed} confirmed, ${res.importedReview} review transaction(s).`);
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const discardMut = useMutation({
    mutationFn: () => deleteStatement(active!.statement.id),
    onSuccess: () => {
      setStagedList((prev) => prev.filter((_, i) => i !== activeIdx));
      setActiveIdx(0);
      show('Discarded staged upload.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) setQueuedFiles((prev) => [...prev, ...files]);
  };

  return (
    <div className="stack-lg">
      <Card className="stack-md">
        <div className="flex-between">
          <div>
            <span className="eyebrow">Step 1 · Multi-Format Statement Engine</span>
            <h2 className="card-title">Upload Bank or Credit Card Statement</h2>
          </div>
          <span className="muted" style={{ fontSize: '12px' }}>PDF · CSV · XLS/XLSX · OFX/QFX · MT940 · CAMT.053</span>
        </div>

        <div
          className="upload-box"
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          style={{ borderColor: dragOver ? 'var(--primary)' : undefined, background: dragOver ? 'var(--surface-hover)' : undefined }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPT}
            aria-label="Upload statement files"
            onChange={(e) => setQueuedFiles(Array.from(e.target.files || []))}
          />
          <p className="muted">Drag & drop one or more statements, or browse files. Supports scanned & password-protected PDFs.</p>
          <div className="inline-form">
            <Select aria-label="Statement Category Hint" value={kindHint} onChange={(e) => setKindHint(e.target.value)}>
              <option value="">Type: Auto-detect Bank / Card</option>
              <option value="BANK">Bank Account Statement</option>
              <option value="CREDIT_CARD">Credit Card Statement</option>
            </Select>
            <Select aria-label="Bank Profile Hint" value={bankHint} onChange={(e) => setBankHint(e.target.value)}>
              <option value="">Bank: Auto-detect (15+ Profiles)</option>
              {BANK_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
            </Select>
            <label className="inline-actions" style={{ fontSize: '13px' }}>
              <input type="checkbox" checked={allowOcr} onChange={(e) => setAllowOcr(e.target.checked)} />
              OCR Scanned Fallback
            </label>
            <label className="inline-actions" style={{ fontSize: '13px' }}>
              <input type="checkbox" checked={allowAiFallback} onChange={(e) => setAllowAiFallback(e.target.checked)} />
              Local AI Rescue
            </label>
          </div>
          <Button
            onClick={() => queuedFiles.length && uploadBatch.mutate(queuedFiles)}
            disabled={queuedFiles.length === 0 || uploadBatch.isPending}
          >
            {uploadBatch.isPending ? 'Detecting & Extracting...' : `Parse & Preview (${queuedFiles.length} file${queuedFiles.length === 1 ? '' : 's'})`}
          </Button>
        </div>

        {stagedList.length > 1 ? (
          <div className="inline-actions" style={{ flexWrap: 'wrap' }}>
            {stagedList.map((st, idx) => (
              <Button key={st.statement.id} size="sm" variant={idx === activeIdx ? 'primary' : 'ghost'}
                onClick={() => setActiveIdx(idx)}>
                {st.statement.fileName} ({st.rows.length})
              </Button>
            ))}
          </div>
        ) : null}
      </Card>

      {completed ? (
        <CompletionSummaryCard
          result={completed}
          onNavigate={navigate}
          onAskAi={() => openAssistantWithPrompt(
            `Summarize key spending, recurring charges, and top merchants from my newly imported statement (batch ${completed.batchId}).`,
          )}
          onReset={() => { setCompleted(null); setQueuedFiles([]); if (fileInputRef.current) fileInputRef.current.value = ''; }}
        />
      ) : null}

      {active ? (
        <>
          <DetectionStepCard
            detail={active}
            accounts={accountsQuery.data || []}
            persons={personsQuery.data || []}
            saving={patchMetaMut.isPending}
            onPatchMeta={(patch) => patchMetaMut.mutate(patch)}
          />
          {active.statement.validation ? (
            <ReconciliationCard
              report={active.statement.validation}
              currency={active.statement.currency}
              category={active.statement.statementCategory}
            />
          ) : null}
          <PreviewRowsTable
            rows={active.rows}
            categories={categoriesQuery.data || []}
            currency={active.statement.currency}
            filter={filter}
            onFilterChange={setFilter}
            onEditRow={(rowId, patch) => patchRowMut.mutate({ rowId, patch })}
          />
          <Card className="stack-md">
            <div>
              <span className="eyebrow">Step 6 · Final Confirmation & Persistence</span>
              <h3 className="card-title">Approve Import into Financial Ledger</h3>
            </div>
            {active.statement.validationStatus === 'FAILED' ? (
              <label className="inline-actions text-danger">
                <input
                  type="checkbox"
                  checked={ackMismatch}
                  onChange={(e) => setAckMap((prev) => ({ ...prev, [active.statement.id]: e.target.checked }))}
                />
                Acknowledge balance reconciliation mismatch to proceed anyway
              </label>
            ) : null}
            <div className="inline-actions" style={{ flexWrap: 'wrap' }}>
              {active.statement.statementCategory === 'CREDIT_CARD' ? (
                <label className="inline-actions" style={{ fontSize: '13px' }}>
                  <input type="checkbox" checked={updateCardDues} onChange={(e) => setUpdateCardDues(e.target.checked)} />
                  Update matching Credit Card statement due & min due
                </label>
              ) : (
                <label className="inline-actions" style={{ fontSize: '13px' }}>
                  <input type="checkbox" checked={updateBalance} onChange={(e) => setUpdateBalance(e.target.checked)} />
                  Update linked Bank Account closing balance
                </label>
              )}
            </div>
            <div className="inline-actions">
              <Button
                onClick={() => confirmMut.mutate()}
                disabled={confirmMut.isPending || (active.statement.validationStatus === 'FAILED' && !ackMismatch)}
              >
                {confirmMut.isPending ? 'Importing...' : `Confirm & Import ${active.rows.filter((r) => r.included).length} Selected Row(s)`}
              </Button>
              <Button variant="ghost" onClick={() => discardMut.mutate()} disabled={discardMut.isPending}>
                Discard Staged Preview
              </Button>
            </div>
          </Card>
        </>
      ) : null}

      {lockedFile ? (
        <div className="modal-backdrop" onMouseDown={() => { setLockedQueue((prev) => prev.slice(1)); setPdfPassword(''); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="PDF Statement Password" onMouseDown={(e) => e.stopPropagation()}>
            <h2>Unlock Encrypted PDF Statement</h2>
            <p>Enter password for <strong>{lockedFile.name}</strong> (used in memory only, never persisted):</p>
            <div style={{ marginTop: '12px' }}>
              <Input type="password" value={pdfPassword} onChange={(e) => setPdfPassword(e.target.value)} placeholder="PDF password" aria-label="PDF statement password" autoFocus />
            </div>
            <div className="modal-actions">
              <Button variant="ghost" onClick={() => { setLockedQueue((prev) => prev.slice(1)); setPdfPassword(''); }}>Skip File</Button>
              <Button onClick={() => unlockMut.mutate({ file: lockedFile, password: pdfPassword })} disabled={!pdfPassword || unlockMut.isPending}>
                {unlockMut.isPending ? 'Unlocking...' : 'Unlock & Preview'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
