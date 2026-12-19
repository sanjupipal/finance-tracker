import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import { getTransactionSource, setTransactionSplits, updateTransaction } from '../../services/api/transactions';
import type { SourceDocument } from '../../services/api/mailbox';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import { Button, IconButton } from '../../components/ui/Button';
import { DateText } from '../../components/ui/DateText';
import { Drawer } from '../../components/ui/Dialog';
import { InlineAlert, Skeleton, WidgetError } from '../../components/ui/Feedback';
import { Checkbox, Field, Input, MoneyInput, Select } from '../../components/ui/Form';
import { CloseIcon } from '../../components/ui/icons';
import { StatusPill } from '../../components/ui/StatusPill';
import { TabPanel, Tabs } from '../../components/ui/Tabs';
import { formatAmount } from '../../lib/format/amount';
import { PermissionGuard } from '../../security/PermissionGuard';
import { useAuthorization } from '../../security/useAuthorization';
import type { Account, Category, Person, TransactionResponse } from '../../types/domain';
import { codeLabel, sourceLabel } from './labels';

export type DrawerTab = 'edit' | 'split' | 'source';

export const TRANSACTION_TYPES = ['EXPENSE', 'INCOME', 'TRANSFER', 'REFUND', 'INVESTMENT'];

const TAB_LABELS: Record<DrawerTab, string> = {
  edit: 'Edit & Rule',
  split: 'Split Categories',
  source: 'Source Evidence',
};

interface SourceEvidenceView {
  notes?: string;
  rawMessage?: { source?: string; text?: string; classification?: string };
  sourceDocument?: SourceDocument;
}

function SourceEvidence({ tx }: { tx: TransactionResponse }) {
  const { openAssistantWithPrompt } = useAssistant();
  const query = useQuery({ queryKey: ['tx-source', tx.id], queryFn: () => getTransactionSource(tx.id) });
  const evidence = (query.data ?? {}) as SourceEvidenceView;
  const message = evidence.rawMessage;
  const doc = evidence.sourceDocument;

  return (
    <div className="stack-md">
      <dl className="evidence-list">
        <dt>Source</dt>
        <dd>{sourceLabel(tx.source)}</dd>
        {tx.paymentMethod ? (
          <>
            <dt>Payment method</dt>
            <dd>{codeLabel(tx.paymentMethod)}</dd>
          </>
        ) : null}
        {tx.referenceId ? (
          <>
            <dt>Reference</dt>
            <dd>
              <code>{tx.referenceId}</code>
            </dd>
          </>
        ) : null}
        {evidence.notes ? (
          <>
            <dt>Notes</dt>
            <dd>{evidence.notes}</dd>
          </>
        ) : null}
      </dl>

      {query.isLoading ? <Skeleton rows={3} /> : null}
      {query.isError ? <WidgetError what="the source evidence" onRetry={() => query.refetch()} /> : null}

      {message ? (
        <section className="stack-sm" aria-label="Original message">
          <h3 className="eyebrow">Original message or statement line</h3>
          <p className="muted">
            {sourceLabel(message.source)}
            {message.classification && message.classification !== 'null' ? ` · ${codeLabel(message.classification)}` : ''}
          </p>
          <pre className="evidence-text">{message.text || 'No text stored.'}</pre>
        </section>
      ) : null}

      {doc ? (
        <section className="stack-sm" aria-label="Source document">
          <h3 className="eyebrow">Attachment or document</h3>
          <dl className="evidence-list">
            <dt>Provider</dt>
            <dd>{codeLabel(doc.sourceProvider)}</dd>
            <dt>Type</dt>
            <dd>{codeLabel(doc.documentType)}</dd>
            <dt>Status</dt>
            <dd>
              <StatusPill status={doc.processingStatus} label={codeLabel(doc.processingStatus)} />
            </dd>
            <dt>Date</dt>
            <dd>
              <DateText value={doc.docDate || doc.createdAt} />
            </dd>
            {doc.statementPeriod ? (
              <>
                <dt>Statement period</dt>
                <dd>{doc.statementPeriod}</dd>
              </>
            ) : null}
            {doc.providerMessageId ? (
              <>
                <dt>Message ID</dt>
                <dd>
                  <code>{doc.providerMessageId}</code>
                </dd>
              </>
            ) : null}
            {doc.errorCode ? (
              <>
                <dt>Error</dt>
                <dd>{codeLabel(doc.errorCode)}</dd>
              </>
            ) : null}
          </dl>
        </section>
      ) : null}

      {query.isSuccess && !message && !doc ? (
        <p className="muted">No message or document is linked to this transaction.</p>
      ) : null}

      {tx.merchant ? (
        <PermissionGuard permission="assistant.access">
          <Button
            variant="secondary"
            onClick={() => openAssistantWithPrompt(`Find receipts or transactions for ${tx.merchant}`)}
          >
            Ask AI for related receipts
          </Button>
        </PermissionGuard>
      ) : null}
    </div>
  );
}

/** Edit, split and source evidence for one transaction. Mount with `key={tx.id}`. */
export function TransactionDrawer({
  tx,
  initialTab,
  categories,
  persons,
  accounts,
  onClose,
  onUpdated,
  notify,
}: {
  tx: TransactionResponse;
  initialTab: DrawerTab;
  categories: Category[];
  persons: Person[];
  accounts: Account[];
  onClose: () => void;
  onUpdated: (updated: TransactionResponse) => void;
  notify: (message: string, type?: 'success' | 'error') => void;
}) {
  const client = useQueryClient();
  const { can } = useAuthorization();
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [edit, setEdit] = useState(() => ({
    txDate: tx.txDate ? tx.txDate.slice(0, 16).replace(' ', 'T') : '',
    merchant: tx.merchant || '',
    amount: String(tx.amount),
    type: tx.type,
    categoryId: tx.categoryId || '',
    accountId: tx.accountId || '',
    personId: tx.personId || '',
    linkedTransactionId: tx.linkedTransactionId || '',
    notes: tx.notes || '',
    tagsText: (tx.tags || []).join(', '),
    saveRule: false,
  }));
  const [splitRows, setSplitRows] = useState(() =>
    tx.splits && tx.splits.length
      ? tx.splits.map((s) => ({ categoryId: s.categoryId, amount: String(s.amount), notes: s.notes || '' }))
      : [{ categoryId: tx.categoryId || '', amount: String(tx.amount), notes: '' }],
  );

  const tabs = (['edit', 'split', 'source'] as const).filter((t) =>
    t === 'source' ? can('transactions.view') : can('transactions.update'),
  );
  const activeTab = tabs.includes(tab) ? tab : tabs[0];

  const updateMut = useMutation({
    mutationFn: () =>
      updateTransaction(tx.id, {
        txDate: edit.txDate ? `${edit.txDate}:00`.slice(0, 19) : undefined,
        amount: Number(edit.amount),
        type: edit.type,
        merchant: edit.merchant,
        categoryId: edit.categoryId,
        accountId: edit.accountId,
        personId: edit.personId,
        linkedTransactionId: edit.linkedTransactionId,
        notes: edit.notes,
        tags: edit.tagsText.split(',').map((s) => s.trim()).filter(Boolean),
        saveRule: edit.saveRule,
      }),
    onSuccess: async (updated) => {
      onUpdated(updated);
      await invalidateLedgerWrites(client);
      notify(edit.saveRule ? 'Transaction updated & merchant rule saved.' : 'Transaction updated.');
    },
    onError: (e: Error) => notify(e.message, 'error'),
  });

  const splitMut = useMutation({
    mutationFn: () =>
      setTransactionSplits(
        tx.id,
        splitRows.map((s) => ({ categoryId: s.categoryId, amount: Number(s.amount), notes: s.notes || undefined })),
      ),
    onSuccess: async (updated) => {
      onUpdated(updated);
      await invalidateLedgerWrites(client);
      notify('Transaction splits saved.');
    },
    onError: (e: Error) => notify(e.message, 'error'),
  });

  const splitSum = splitRows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
  const splitRemaining = Number((tx.amount - splitSum).toFixed(2));
  const splitIncomplete = splitRows.some((r) => !r.categoryId || !(Number(r.amount) >= 0.01));
  const setRow = (index: number, patch: Partial<(typeof splitRows)[number]>) =>
    setSplitRows(splitRows.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  return (
    <Drawer title={tx.merchant || 'Transaction Details'} onClose={onClose}>
      <Tabs
        idBase="tx-drawer"
        label="Transaction details"
        tabs={tabs.map((id) => ({ id, label: TAB_LABELS[id] }))}
        active={activeTab}
        onChange={setTab}
      />

      {activeTab ? (
        <TabPanel idBase="tx-drawer" id={activeTab}>
          {activeTab === 'edit' ? (
            <div className="stack-md">
              <Field label="Date & Time">
                <Input type="datetime-local" value={edit.txDate} onChange={(e) => setEdit({ ...edit, txDate: e.target.value })} />
              </Field>
              <div className="grid-2">
                <Field label="Merchant">
                  <Input value={edit.merchant} onChange={(e) => setEdit({ ...edit, merchant: e.target.value })} />
                </Field>
                <Field label="Amount (₹)">
                  <MoneyInput value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} />
                </Field>
              </div>
              <div className="grid-2">
                <Field label="Type">
                  <Select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>
                    {TRANSACTION_TYPES.map((type) => <option key={type} value={type}>{codeLabel(type)}</option>)}
                  </Select>
                </Field>
                <Field label="Category">
                  <Select value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })}>
                    <option value="">Uncategorized</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
              </div>
              <div className="grid-2">
                <Field label="Account">
                  <Select value={edit.accountId} onChange={(e) => setEdit({ ...edit, accountId: e.target.value })}>
                    <option value="">No Account</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </Field>
                <Field label="Household Member">
                  <Select value={edit.personId} onChange={(e) => setEdit({ ...edit, personId: e.target.value })}>
                    <option value="">Shared / Household</option>
                    {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                </Field>
              </div>
              {edit.type === 'REFUND' ? (
                <Field label="Linked Original Expense ID">
                  <Input value={edit.linkedTransactionId} onChange={(e) => setEdit({ ...edit, linkedTransactionId: e.target.value })} />
                </Field>
              ) : null}
              <Field label="Tags (comma-separated)">
                <Input value={edit.tagsText} onChange={(e) => setEdit({ ...edit, tagsText: e.target.value })} placeholder="goa-trip, reimbursable" />
              </Field>
              <Field label="Notes">
                <Input value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
              </Field>
              <Checkbox
                checked={edit.saveRule}
                onChange={(e) => setEdit({ ...edit, saveRule: e.target.checked })}
                label={`Always categorize “${edit.merchant || 'this merchant'}” with selected category`}
              />
              <Button onClick={() => updateMut.mutate()} loading={updateMut.isPending}>
                {updateMut.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          ) : null}

          {activeTab === 'split' ? (
            <div className="stack-md">
              <p className="muted">
                Parent total: {formatAmount(tx.amount, { precision: 'paise' })} · Remaining to allocate:{' '}
                <strong>{formatAmount(splitRemaining, { precision: 'paise' })}</strong>
              </p>
              {splitRows.map((row, idx) => (
                <div key={idx} className="split-row">
                  <Select aria-label={`Category for split ${idx + 1}`} value={row.categoryId} onChange={(e) => setRow(idx, { categoryId: e.target.value })}>
                    <option value="">Category</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  <MoneyInput aria-label={`Amount for split ${idx + 1}`} value={row.amount} onChange={(e) => setRow(idx, { amount: e.target.value })} />
                  <IconButton aria-label={`Remove split ${idx + 1}`} onClick={() => setSplitRows(splitRows.filter((_, i) => i !== idx))}>
                    <CloseIcon />
                  </IconButton>
                </div>
              ))}
              {Math.abs(splitRemaining) > 0.01 ? (
                <InlineAlert variant="warning">The splits must add up to the parent total before you can save.</InlineAlert>
              ) : null}
              {splitIncomplete ? (
                <InlineAlert variant="warning">Choose a category and enter an amount for every split.</InlineAlert>
              ) : null}
              <div className="inline-actions">
                <Button variant="secondary" onClick={() => setSplitRows([...splitRows, { categoryId: '', amount: '0', notes: '' }])}>
                  + Add Split
                </Button>
                <Button onClick={() => splitMut.mutate()} disabled={splitIncomplete || Math.abs(splitRemaining) > 0.01 || splitMut.isPending}>
                  Save Splits
                </Button>
              </div>
            </div>
          ) : null}

          {activeTab === 'source' ? <SourceEvidence tx={tx} /> : null}
        </TabPanel>
      ) : null}
    </Drawer>
  );
}
