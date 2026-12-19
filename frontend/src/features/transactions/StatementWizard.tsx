import { useRef, useState, type DragEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  confirmStatement,
  deleteStatement,
  getStatementDetail,
  listStatements,
  updateStatementMetadata,
  updateStatementRow,
  uploadStatement,
  type ConfirmResult,
  type StatementDetail,
  type StatementSummary,
} from '../../services/api/statements';
import { listAccounts, listCategories, listPersons } from '../../services/api/transactions';
import { ApiError } from '../../services/http/client';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { InlineAlert } from '../../components/ui/Feedback';
import { Checkbox, Field, Input, Select } from '../../components/ui/Form';
import { Toast } from '../../components/ui/Toast';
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

const rowsToImport = (count: number) => (count === 1 ? 'Import 1 row' : `Import ${count} rows`);

export function StatementWizard({ onImported }: { onImported: () => Promise<void> }) {
  const client = useQueryClient();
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
  const [previewOpen, setPreviewOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [filter, setFilter] = useState<RowFilter>('ALL');
  const [ackMap, setAckMap] = useState<Record<string, boolean>>({});
  const [updateBalance, setUpdateBalance] = useState(false);
  const [updateCardDues, setUpdateCardDues] = useState(true);
  const [completed, setCompleted] = useState<ConfirmResult | null>(null);

  const [lockedQueue, setLockedQueue] = useState<File[]>([]);
  const lockedFile = lockedQueue[0] || null;
  const [pdfPassword, setPdfPassword] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: listAccounts });
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: listCategories });
  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons });
  const statementsQuery = useQuery({ queryKey: ['statements'], queryFn: listStatements });

  const active = stagedList[activeIdx] || null;
  const ackMismatch = active ? Boolean(ackMap[active.statement.id]) : false;
  // Previews left on the server by an earlier visit.
  const unfinished = (Array.isArray(statementsQuery.data) ? statementsQuery.data : []).filter(
    (s) => s.status === 'PREVIEW_READY' && !stagedList.some((item) => item.statement.id === s.id),
  );

  const openPreview = (added: StatementDetail[]) => {
    setStagedList((prev) => [...prev, ...added]);
    setActiveIdx(stagedList.length);
    setFilter('ALL');
    setCompleted(null);
    setPreviewOpen(true);
  };

  const uploadOptions = () => ({
    bankHint: bankHint || undefined,
    kindHint: kindHint || undefined,
    allowOcr,
    allowAiFallback,
  });

  const uploadBatch = useMutation({
    mutationFn: async (files: File[]) => {
      const results: StatementDetail[] = [];
      const locked: File[] = [];
      for (const f of files) {
        try {
          results.push(await uploadStatement(f, uploadOptions()));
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
        openPreview(results);
        setQueuedFiles([]);
        show(results.length === 1 ? 'Statement ready to review.' : `${results.length} statements ready to review.`);
      }
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const unlockMut = useMutation({
    mutationFn: ({ file, password }: { file: File; password: string }) =>
      uploadStatement(file, { password, ...uploadOptions() }),
    onSuccess: (res) => {
      setLockedQueue((prev) => prev.slice(1));
      setPdfPassword('');
      openPreview([res]);
      show('Unlocked and extracted statement for preview.');
    },
    onError: (err: Error) => {
      setPdfPassword('');
      show(err.message, 'error');
    },
  });

  const resumeMut = useMutation({
    mutationFn: (summary: StatementSummary) => getStatementDetail(summary.id),
    onSuccess: (detail) => openPreview([detail]),
    onError: (err: Error) => show(err.message, 'error'),
  });

  const replaceStaged = (updated: StatementDetail) => {
    setStagedList((prev) => prev.map((item) => (item.statement.id === updated.statement.id ? updated : item)));
  };

  const dropStaged = (id: string) => {
    setStagedList((prev) => prev.filter((item) => item.statement.id !== id));
    setActiveIdx(0);
    setPreviewOpen(false);
    client.setQueryData<StatementSummary[]>(['statements'], (list) =>
      Array.isArray(list) ? list.filter((s) => s.id !== id) : list,
    );
  };

  const patchMetaMut = useMutation({
    mutationFn: (patch: Record<string, string>) => updateStatementMetadata(active!.statement.id, patch),
    onSuccess: (updated) => {
      replaceStaged(updated);
      show('Statement details updated and duplicates rechecked.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const patchRowMut = useMutation({
    mutationFn: ({ rowId, patch }: { rowId: string; patch: Record<string, unknown> }) =>
      updateStatementRow(active!.statement.id, rowId, patch),
    onSuccess: replaceStaged,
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
      dropStaged(res.statementId);
      await onImported();
      show(`Imported ${res.importedConfirmed} confirmed and ${res.importedReview} for review.`);
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const discardMut = useMutation({
    mutationFn: (id: string) => deleteStatement(id),
    onSuccess: (_, id) => {
      setDiscarding(false);
      dropStaged(id);
      show('Discarded staged upload.');
    },
    onError: (err: Error) => {
      setDiscarding(false);
      show(err.message, 'error');
    },
  });

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) setQueuedFiles((prev) => [...prev, ...files]);
  };

  const closePreview = () => {
    // Row fields save on blur; do that before they unmount.
    (document.activeElement as HTMLElement | null)?.blur();
    setPreviewOpen(false);
  };

  const skipLocked = () => {
    setLockedQueue((prev) => prev.slice(1));
    setPdfPassword('');
  };

  return (
    <div className="stack-lg">
      <Card className="stack-md">
        <h2 className="card-title">Upload a statement</h2>

        {stagedList.length > 0 && !previewOpen ? (
          <InlineAlert
            action={<Button variant="secondary" onClick={() => setPreviewOpen(true)}>Resume preview</Button>}
          >
            {stagedList.length === 1
              ? '1 statement preview is not imported yet.'
              : `${stagedList.length} statement previews are not imported yet.`}
          </InlineAlert>
        ) : null}
        {unfinished.slice(0, 5).map((s) => (
          <InlineAlert
            key={s.id}
            action={
              <Button
                variant="secondary"
                aria-label={`Resume ${s.fileName}`}
                disabled={resumeMut.isPending}
                onClick={() => resumeMut.mutate(s)}
              >
                Resume
              </Button>
            }
          >
            Unfinished preview from earlier: {s.fileName}
          </InlineAlert>
        ))}

        <div
          className={`statement-drop${dragOver ? ' drag-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          {/* The native control is visually hidden but still focusable; its label is the button. */}
          <label className="file-button">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPT}
              className="sr-only"
              onChange={(e) => setQueuedFiles(Array.from(e.target.files || []))}
            />
            Choose statement files
          </label>
          <p>or drag them here. Scanned and password-protected PDFs work.</p>
          <p className="statement-formats">PDF, CSV, Excel, OFX, QFX, MT940 or CAMT.053</p>
          {queuedFiles.length ? (
            <ul className="statement-files" aria-label="Selected files">
              {queuedFiles.map((file, index) => (
                <li key={`${file.name}-${index}`}>{file.name}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="grid-2">
          <Field label="Statement type">
            <Select value={kindHint} onChange={(e) => setKindHint(e.target.value)}>
              <option value="">Auto-detect</option>
              <option value="BANK">Bank account statement</option>
              <option value="CREDIT_CARD">Credit card statement</option>
            </Select>
          </Field>
          <Field label="Bank">
            <Select value={bankHint} onChange={(e) => setBankHint(e.target.value)}>
              <option value="">Auto-detect</option>
              {BANK_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
            </Select>
          </Field>
        </div>
        <div className="inline-actions">
          <Checkbox label="Read scanned pages (OCR)" checked={allowOcr} onChange={(e) => setAllowOcr(e.target.checked)} />
          <Checkbox label="Use on-device AI if reading fails" checked={allowAiFallback} onChange={(e) => setAllowAiFallback(e.target.checked)} />
        </div>
        <div className="inline-actions">
          <Button
            onClick={() => queuedFiles.length && uploadBatch.mutate(queuedFiles)}
            disabled={queuedFiles.length === 0 || uploadBatch.isPending}
          >
            {uploadBatch.isPending
              ? 'Reading...'
              : queuedFiles.length > 1
                ? `Preview ${queuedFiles.length} statements`
                : 'Preview statement'}
          </Button>
          {queuedFiles.length === 0 ? <span className="muted">Choose a file first.</span> : null}
        </div>
      </Card>

      {completed ? (
        <CompletionSummaryCard
          result={completed}
          onNavigate={navigate}
          onAskAi={() => openAssistantWithPrompt(
            `Summarize key spending, recurring charges, and top merchants from my newly imported statement (batch ${completed.batchId}).`,
          )}
          onReset={() => {
            setCompleted(null);
            setQueuedFiles([]);
            if (fileInputRef.current) fileInputRef.current.value = '';
          }}
        />
      ) : null}

      {previewOpen && active && !lockedFile ? (
        <Dialog title="Review statement" onClose={closePreview}>
          <div className="wizard-preview">
            {stagedList.length > 1 ? (
              <div className="inline-actions" role="group" aria-label="Uploaded statements">
                {stagedList.map((st, idx) => (
                  <Button
                    key={st.statement.id}
                    variant={idx === activeIdx ? 'primary' : 'secondary'}
                    aria-pressed={idx === activeIdx}
                    onClick={() => setActiveIdx(idx)}
                  >
                    {st.statement.fileName} ({st.rows.length})
                  </Button>
                ))}
              </div>
            ) : null}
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
              key={active.statement.id}
              rows={active.rows}
              categories={categoriesQuery.data || []}
              currency={active.statement.currency}
              filter={filter}
              onFilterChange={setFilter}
              onEditRow={(rowId, patch) => patchRowMut.mutate({ rowId, patch })}
            />
            <Card className="stack-md">
              <h3 className="card-title">Import into your transactions</h3>
              {active.statement.validationStatus === 'FAILED' ? (
                <Checkbox
                  className="text-negative"
                  label="The balances do not match. Import anyway"
                  checked={ackMismatch}
                  onChange={(e) => setAckMap((prev) => ({ ...prev, [active.statement.id]: e.target.checked }))}
                />
              ) : null}
              {active.statement.statementCategory === 'CREDIT_CARD' ? (
                <Checkbox
                  label="Update the card's statement due and minimum due"
                  checked={updateCardDues}
                  onChange={(e) => setUpdateCardDues(e.target.checked)}
                />
              ) : (
                <Checkbox
                  label="Update the bank account's closing balance"
                  checked={updateBalance}
                  onChange={(e) => setUpdateBalance(e.target.checked)}
                />
              )}
              <div className="inline-actions">
                <Button
                  onClick={() => confirmMut.mutate()}
                  disabled={confirmMut.isPending || (active.statement.validationStatus === 'FAILED' && !ackMismatch)}
                >
                  {confirmMut.isPending ? 'Importing...' : rowsToImport(active.rows.filter((r) => r.included).length)}
                </Button>
                <Button variant="secondary" onClick={() => setDiscarding(true)} disabled={discardMut.isPending}>
                  Discard preview
                </Button>
              </div>
            </Card>
          </div>
        </Dialog>
      ) : null}

      {discarding && active ? (
        <ConfirmDialog
          variant="danger"
          title={`Discard the preview of ${active.statement.fileName}?`}
          description="Your row edits are lost and nothing from this file is imported."
          confirmLabel="Discard"
          pending={discardMut.isPending}
          onCancel={() => setDiscarding(false)}
          onConfirm={() => discardMut.mutate(active.statement.id)}
        />
      ) : null}

      {lockedFile ? (
        <Dialog key={lockedFile.name} title="Unlock the PDF" onClose={skipLocked} initialFocus={passwordRef}>
          <form
            className="stack-md"
            onSubmit={(e) => {
              e.preventDefault();
              if (pdfPassword && !unlockMut.isPending) unlockMut.mutate({ file: lockedFile, password: pdfPassword });
            }}
          >
            <p>
              Enter the password for <strong>{lockedFile.name}</strong>. It is used once and never saved.
            </p>
            <Input
              ref={passwordRef}
              type="password"
              value={pdfPassword}
              onChange={(e) => setPdfPassword(e.target.value)}
              aria-label="PDF statement password"
            />
            <div className="modal-actions">
              <Button variant="secondary" onClick={skipLocked}>Skip file</Button>
              <Button type="submit" disabled={!pdfPassword || unlockMut.isPending}>
                {unlockMut.isPending ? 'Unlocking...' : 'Unlock and preview'}
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
