import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createBill,
  deleteBill,
  listBills,
  listRecurringPatterns,
  markBillPaid,
  skipBill,
} from '../../services/api/bills';
import { loadReferenceData, type ReferenceData } from '../../services/api/settings';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateText } from '../../components/ui/DateText';
import { ConfirmDialog, Drawer } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, LoadingState, WidgetError } from '../../components/ui/Feedback';
import { Checkbox, Field, Input, MoneyInput, Select } from '../../components/ui/Form';
import { FinancialSummaryCard, MetricCard } from '../../components/ui/MetricCard';
import { ScopeChip } from '../../components/ui/PeriodSelector';
import { StatusPill, labelFor } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { zodResolver } from '../../components/ui/zodResolver';
import { useToast } from '../../hooks';
import { formatAmount } from '../../lib/format/amount';
import { formatShortDate } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';
import { useAuthorization } from '../../security/useAuthorization';
import type { BillView, RecurringPattern } from '../../types/domain';
import { positiveAmount, sumMoney } from './money';

const billSchema = z.object({
  name: z.string().trim().min(1, 'Enter a bill name.'),
  merchantPattern: z.string(),
  amount: positiveAmount,
  cadence: z.string(),
  nextDueDate: z.string().min(1, 'Choose the next due date.'),
  categoryId: z.string(),
  accountId: z.string(),
  autoPay: z.boolean(),
});
type BillForm = z.infer<typeof billSchema>;
type NewBill = Parameters<typeof createBill>[0];

/** What the confirm dialog is about. `txId` is the chosen candidate payment. */
type Pending =
  | { action: 'paid'; bill: BillView; txId?: string }
  | { action: 'skip'; bill: BillView }
  | { action: 'delete'; bill: BillView };

function BillStatus({ bill }: { bill: BillView }) {
  if (bill.status === 'PAID') return <StatusPill status="PAID" />;
  if (bill.status === 'SKIPPED') return <StatusPill status="SKIPPED" />;
  return <StatusPill status={bill.daysUntilDue < 0 || bill.status === 'OVERDUE' ? 'OVERDUE' : 'DUE'} />;
}

const money = (value: number) => formatAmount(value, { precision: 'paise' });

function candidateIds(bill: BillView): string[] {
  const full = bill.candidatePayments ?? [];
  return full.length ? full.map((c) => c.id) : (bill.candidatePaymentTxIds ?? []);
}

function AddBillDrawer({
  settings,
  onClose,
  onSave,
  saving,
}: {
  settings?: ReferenceData;
  onClose: () => void;
  onSave: (bill: NewBill) => void;
  saving: boolean;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BillForm>({
    resolver: zodResolver(billSchema),
    defaultValues: {
      name: '',
      merchantPattern: '',
      amount: '',
      cadence: 'MONTHLY',
      nextDueDate: localDateISO(),
      categoryId: '',
      accountId: '',
      autoPay: false,
    },
  });

  const submit = handleSubmit((values) =>
    onSave({
      name: values.name,
      merchantPattern: values.merchantPattern.trim() || values.name,
      amount: Number(values.amount),
      cadence: values.cadence,
      nextDueDate: values.nextDueDate,
      categoryId: values.categoryId || undefined,
      accountId: values.accountId || undefined,
      autoPay: values.autoPay,
    }),
  );

  return (
    <Drawer title="Add tracked bill" onClose={onClose}>
      <form className="stack-md" onSubmit={submit} noValidate>
        <Field label="Bill name" required error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
        <Field label="Amount" required error={errors.amount?.message}>
          <MoneyInput {...register('amount')} />
        </Field>
        <Field label="Repeats">
          <Select {...register('cadence')}>
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
            <option value="YEARLY">Yearly</option>
            <option value="WEEKLY">Weekly</option>
            <option value="ONE_TIME">One time</option>
          </Select>
        </Field>
        <Field label="Next due date" required error={errors.nextDueDate?.message}>
          <Input type="date" {...register('nextDueDate')} />
        </Field>
        <Field label="Match payments containing" hint="Optional. Defaults to the bill name.">
          <Input {...register('merchantPattern')} />
        </Field>
        <Field label="Category">
          <Select {...register('categoryId')}>
            <option value="">Not specified</option>
            {(settings?.categories ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Account">
          <Select {...register('accountId')}>
            <option value="">Not specified</option>
            {(settings?.accounts ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Checkbox label="Paid automatically" {...register('autoPay')} />
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Add Bill
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

export function BillsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const canManage = useAuthorization().can('bills.manage');

  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});

  const billsQuery = useQuery({ queryKey: ['bills'], queryFn: listBills });
  const recurringQuery = useQuery({ queryKey: ['recurring-patterns'], queryFn: listRecurringPatterns });
  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });

  const refreshAll = async () => {
    await Promise.all(
      ['bills', 'recurring-patterns', 'dashboard', 'zerobase', 'insights'].map((key) =>
        client.invalidateQueries({ queryKey: [key] }),
      ),
    );
  };
  const fail = (error: Error) => {
    setPending(null);
    show(error.message, 'error');
  };
  const done = (message: string) => async () => {
    setPending(null);
    await refreshAll();
    show(message);
  };

  const createMutation = useMutation({
    mutationFn: createBill,
    onSuccess: async () => {
      setAdding(false);
      await refreshAll();
      show('Bill saved.');
    },
    onError: fail,
  });
  const payMutation = useMutation({
    mutationFn: ({ id, txId }: { id: string; txId?: string }) => markBillPaid(id, txId),
    onSuccess: done('Bill marked as paid.'),
    onError: fail,
  });
  const skipMutation = useMutation({
    mutationFn: (id: string) => skipBill(id),
    onSuccess: done('Cycle skipped.'),
    onError: fail,
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBill(id),
    onSuccess: done('Bill deleted.'),
    onError: fail,
  });

  if (billsQuery.isLoading) return <LoadingState label="Loading bills & recurring..." />;
  if (billsQuery.isError || !billsQuery.data) {
    return <ErrorState message="Unable to load bills and recurring payments." onRetry={() => billsQuery.refetch()} />;
  }

  const bills = billsQuery.data;
  const patterns = recurringQuery.data ?? [];
  const pendingBills = bills.filter((b) => ['UPCOMING', 'DUE_SOON', 'OVERDUE'].includes(b.status));

  const trackPatternAsBill = (pattern: RecurringPattern) =>
    createMutation.mutate({
      name: pattern.merchant,
      merchantPattern: pattern.merchant,
      amount: pattern.estimatedAmount,
      cadence: pattern.cadence || 'MONTHLY',
      nextDueDate: pattern.nextExpectedDue,
      autoPay: false,
    });

  const billActions = (bill: BillView) => {
    if (bill.status === 'PAID' || bill.status === 'SKIPPED') return null;
    const ids = candidateIds(bill);
    const txId = chosen[bill.id] ?? ids[0];
    const payLabel = txId ? 'Confirm Match' : 'Mark paid';
    return (
      <div className="inline-actions plan-row-actions">
        {ids.length ? (
          <Select
            className="plan-match"
            aria-label={`Matching payment for ${bill.name}`}
            value={txId}
            onChange={(e) => setChosen((prev) => ({ ...prev, [bill.id]: e.target.value }))}
          >
            {bill.candidatePayments?.length
              ? bill.candidatePayments.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatShortDate(c.txDate)} · {c.merchant} · {money(c.amount)}
                  </option>
                ))
              : ids.map((id) => (
                  <option key={id} value={id}>
                    Transaction {id.slice(0, 8)}
                  </option>
                ))}
          </Select>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          aria-label={`${payLabel}, ${bill.name}`}
          onClick={() => setPending({ action: 'paid', bill, txId })}
        >
          {payLabel}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Skip, ${bill.name}`}
          onClick={() => setPending({ action: 'skip', bill })}
        >
          Skip
        </Button>
      </div>
    );
  };

  const billColumns: Column<BillView>[] = [
    {
      id: 'name',
      header: 'Bill',
      sortValue: (b) => b.name,
      cell: (b) => (
        <>
          <span className="cell-title">{b.name}</span>
          <span className="cell-meta">
            {labelFor(b.cadence)}
            {b.autoPay ? ' · Auto-pay' : ''}
            {b.merchantPattern && b.merchantPattern !== b.name ? ` · Matches “${b.merchantPattern}”` : ''}
          </span>
        </>
      ),
    },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      sortValue: (b) => b.amount,
      cell: (b) => <Amount value={b.amount} kind="liability" precision="paise" />,
    },
    {
      id: 'due',
      header: 'Next due',
      sortValue: (b) => b.nextDueDate,
      cell: (b) => (
        <DateText
          value={b.nextDueDate}
          daysUntilDue={b.status === 'PAID' || b.status === 'SKIPPED' ? undefined : b.daysUntilDue}
        />
      ),
    },
    { id: 'status', header: 'Status', cell: (b) => <BillStatus bill={b} /> },
    ...(canManage ? [{ id: 'pay', header: 'Payment', cell: billActions }] : []),
  ];

  const patternColumns: Column<RecurringPattern>[] = [
    { id: 'merchant', header: 'Merchant', sortValue: (p) => p.merchant, cell: (p) => <span className="cell-title">{p.merchant}</span> },
    {
      id: 'amount',
      header: 'Estimated amount',
      align: 'end',
      sortValue: (p) => p.estimatedAmount,
      cell: (p) => <Amount value={p.estimatedAmount} precision="paise" />,
    },
    { id: 'cadence', header: 'Repeats', cell: (p) => labelFor(p.cadence) },
    {
      id: 'seen',
      header: 'Seen',
      cell: (p) => (
        <span>
          {p.occurrences} times, last <DateText value={p.lastCharged} />
        </span>
      ),
    },
    { id: 'next', header: 'Next expected', cell: (p) => <DateText value={p.nextExpectedDue} /> },
    {
      id: 'track',
      header: 'Tracking',
      cell: (p) =>
        p.trackedAsBill ? (
          <StatusPill status="confirmed" label="Tracked" />
        ) : canManage ? (
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Track as bill, ${p.merchant}`}
            disabled={createMutation.isPending}
            onClick={() => trackPatternAsBill(p)}
          >
            Track as bill
          </Button>
        ) : (
          'Not tracked'
        ),
    },
  ];

  return (
    <div className="planning stack-lg">
      <div className="page-toolbar">
        <ScopeChip>Household-wide</ScopeChip>
        {canManage ? <Button onClick={() => setAdding(true)}>Add bill</Button> : null}
      </div>

      <div className="stat-grid">
        <FinancialSummaryCard eyebrow="Active Tracked Bills" value={String(bills.length)} subtitle="Deducted from Safe to spend" />
        <MetricCard
          label="Pending and overdue"
          value={sumMoney(pendingBills.map((b) => b.amount))}
          context={`${pendingBills.filter((b) => b.daysUntilDue < 0).length} overdue`}
        />
        <FinancialSummaryCard eyebrow="Detected subscriptions" value={String(patterns.length)} subtitle="Repeating merchants" />
        <FinancialSummaryCard eyebrow="Not yet tracked" value={String(patterns.filter((p) => !p.trackedAsBill).length)} />
      </div>

      <Card className="stack-md">
        <h2 className="card-title">Upcoming bills</h2>
        {bills.length === 0 ? (
          <EmptyState message="No bills tracked yet. Add a bill, or track one of the detected subscriptions below." />
        ) : (
          <DataTable
            caption="Upcoming bills"
            noun="bills"
            cap={Infinity}
            rows={bills}
            columns={billColumns}
            rowKey={(b) => b.id}
            rowLabel={(b) => `${b.name}, ${money(b.amount)}`}
            initialSort={{ id: 'due', direction: 'asc' }}
            actions={
              canManage
                ? (bill) => [
                    { id: 'delete', label: 'Delete', tone: 'danger', onSelect: () => setPending({ action: 'delete', bill }) },
                  ]
                : undefined
            }
          />
        )}
      </Card>

      <Card className="stack-md">
        <h2 className="card-title">Detected recurring payments</h2>
        <p className="muted">Confirmed expenses that repeat across at least two billing cycles.</p>
        {recurringQuery.isLoading ? (
          <LoadingState label="Looking for recurring payments..." />
        ) : recurringQuery.isError ? (
          <WidgetError what="recurring payments" onRetry={() => void recurringQuery.refetch()} />
        ) : patterns.length === 0 ? (
          <EmptyState message="No repeating payments detected yet." />
        ) : (
          <DataTable
            caption="Detected recurring payments"
            noun="recurring payments"
            cap={Infinity}
            rows={patterns}
            columns={patternColumns}
            rowKey={(p) => p.merchant}
            rowLabel={(p) => p.merchant}
          />
        )}
      </Card>

      {adding ? (
        <AddBillDrawer
          settings={settingsQuery.data}
          saving={createMutation.isPending}
          onClose={() => setAdding(false)}
          onSave={(bill) => createMutation.mutate(bill)}
        />
      ) : null}
      {pending ? (
        <BillConfirm
          pending={pending}
          busy={payMutation.isPending || skipMutation.isPending || deleteMutation.isPending}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            if (pending.action === 'paid') payMutation.mutate({ id: pending.bill.id, txId: pending.txId });
            else if (pending.action === 'skip') skipMutation.mutate(pending.bill.id);
            else deleteMutation.mutate(pending.bill.id);
          }}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}

/** Mark paid, Skip and Confirm Match cannot be reversed by any API, so each confirms first. */
function BillConfirm({
  pending,
  busy,
  onConfirm,
  onCancel,
}: {
  pending: Pending;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { bill } = pending;
  const after = bill.cadence === 'ONE_TIME' ? 'closes the bill' : 'moves it to its next due date';
  const match = pending.action === 'paid' ? bill.candidatePayments?.find((c) => c.id === pending.txId) : undefined;
  const copy = {
    paid: pending.action === 'paid' && pending.txId
      ? {
          title: `Confirm the payment for ${bill.name}?`,
          description: `Records ${
            match ? `${match.merchant}, ${money(match.amount)} on ${formatShortDate(match.txDate)},` : 'the selected transaction'
          } as the payment for ${bill.name} and ${after}. This can't be undone.`,
          confirmLabel: 'Confirm payment',
        }
      : {
          title: `Mark ${bill.name}, ${money(bill.amount)}, as paid?`,
          description: `Marks ${bill.name} paid and ${after}. This can't be undone.`,
          confirmLabel: 'Mark as paid',
        },
    skip: {
      title: `Skip this cycle of ${bill.name}?`,
      description: `No payment is recorded. This ${after}. This can't be undone.`,
      confirmLabel: 'Skip cycle',
    },
    delete: {
      title: `Delete ${bill.name}, ${money(bill.amount)}?`,
      description: 'Removes the scheduled bill and unlinks any matched transaction. The transactions are kept.',
      confirmLabel: 'Delete bill',
    },
  }[pending.action];
  return (
    <ConfirmDialog
      {...copy}
      variant={pending.action === 'delete' ? 'danger' : 'primary'}
      pending={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
