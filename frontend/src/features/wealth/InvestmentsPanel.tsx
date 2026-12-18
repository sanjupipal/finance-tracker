import { useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createInvestment,
  deleteInvestment,
  getAssetAllocation,
  loadInvestments,
  updateInvestment,
} from '../../services/api/investments';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateText } from '../../components/ui/DateText';
import { ConfirmDialog, Drawer } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, LoadingState, WidgetError } from '../../components/ui/Feedback';
import { Field, Input, MoneyInput, Select } from '../../components/ui/Form';
import { FinancialSummaryCard, MetricCard } from '../../components/ui/MetricCard';
import { Badge, labelFor } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { zodResolver } from '../../components/ui/zodResolver';
import { useToast } from '../../hooks';
import { formatAmount } from '../../lib/format/amount';
import { formatShortDate } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';
import { useAuthorization } from '../../security/useAuthorization';
import type { InvestmentView, Person } from '../../types/domain';
import { positiveAmount, sumMoney } from '../planning/money';

const ASSET_TYPES = ['MUTUAL_FUND', 'SIP', 'GOLD', 'STOCKS', 'RETIREMENT'];
const typeLabel = (type: string) => (type === 'SIP' ? 'SIP' : labelFor(type));

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  type: z.string().min(1),
  contributionAmount: positiveAmount,
  investmentDate: z.string().min(1, 'Choose a date.'),
  personId: z.string(),
  notes: z.string(),
});
type FormData = z.infer<typeof schema>;

function InvestmentDrawer({
  editing,
  persons,
  saving,
  onClose,
  onSave,
}: {
  editing: InvestmentView | null;
  persons: Person[];
  saving: boolean;
  onClose: () => void;
  onSave: (values: FormData) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: editing?.name ?? '',
      type: editing?.type ?? 'MUTUAL_FUND',
      contributionAmount: editing ? String(editing.contributionAmount) : '',
      investmentDate: editing?.investmentDate ?? localDateISO(),
      personId: editing?.personId ?? '',
      notes: editing?.notes ?? '',
    },
  });
  return (
    <Drawer title={editing ? `Edit investment: ${editing.name}` : 'Add investment'} onClose={onClose}>
      <form className="stack-md" onSubmit={handleSubmit(onSave)} noValidate>
        <Field label="Instrument or fund name" required error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
        <Field label="Asset type">
          <Select {...register('type')}>
            {ASSET_TYPES.map((type) => (
              <option key={type} value={type}>
                {typeLabel(type)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Amount contributed" required error={errors.contributionAmount?.message}>
          <MoneyInput {...register('contributionAmount')} />
        </Field>
        <Field label="Date" required error={errors.investmentDate?.message}>
          <Input type="date" {...register('investmentDate')} />
        </Field>
        <Field label="Investor">
          <Select {...register('personId')}>
            <option value="">Shared / Household</option>
            {persons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Notes" hint="Optional">
          <Input {...register('notes')} />
        </Field>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? 'Update investment' : 'Save investment'}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

export function InvestmentsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const canManage = useAuthorization().can('investments.manage');
  const [form, setForm] = useState<{ editing: InvestmentView | null } | null>(null);
  const [deleting, setDeleting] = useState<InvestmentView | null>(null);

  const query = useQuery({ queryKey: ['investments'], queryFn: loadInvestments });
  const allocationQuery = useQuery({ queryKey: ['investment-allocation'], queryFn: getAssetAllocation });

  const invalidateAll = async () => {
    await Promise.all(
      ['investments', 'investment-allocation', 'net-worth', 'dashboard'].map((key) =>
        client.invalidateQueries({ queryKey: [key] }),
      ),
    );
  };

  const saveMut = useMutation({
    mutationFn: (values: FormData) => {
      const payload = {
        name: values.name,
        type: values.type,
        contributionAmount: Number(values.contributionAmount),
        investmentDate: values.investmentDate,
        personId: values.personId || undefined,
        notes: values.notes || undefined,
      };
      return form?.editing?.id ? updateInvestment(form.editing.id, payload) : createInvestment(payload);
    },
    onSuccess: async () => {
      const edited = Boolean(form?.editing);
      setForm(null);
      await invalidateAll();
      show(edited ? 'Investment updated.' : 'Investment recorded.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteInvestment(id),
    onSuccess: async () => {
      setDeleting(null);
      await invalidateAll();
      show('Investment deleted.');
    },
    onError: (e: Error) => {
      setDeleting(null);
      show(e.message, 'error');
    },
  });

  if (query.isLoading) return <LoadingState label="Loading investments..." />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load investments." onRetry={() => query.refetch()} />;
  }

  const { rows, persons } = query.data;
  const investor = (r: InvestmentView) => persons.find((p) => p.id === r.personId)?.name || 'Household';
  const label = (r: InvestmentView) =>
    `${r.name}, ${formatAmount(r.contributionAmount, { precision: 'paise' })}, ${formatShortDate(r.investmentDate)}`;

  const columns: Column<InvestmentView>[] = [
    {
      id: 'name',
      header: 'Name',
      sortValue: (r) => r.name,
      cell: (r) => (
        <>
          <span className="cell-title">{r.name}</span>
          {r.notes ? <span className="cell-meta">{r.notes}</span> : null}
        </>
      ),
    },
    { id: 'date', header: 'Date', sortValue: (r) => r.investmentDate, cell: (r) => <DateText value={r.investmentDate} /> },
    { id: 'type', header: 'Type', cell: (r) => <Badge>{typeLabel(r.type)}</Badge> },
    { id: 'investor', header: 'Investor', cell: investor },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      sortValue: (r) => r.contributionAmount,
      cell: (r) => <Amount value={r.contributionAmount} precision="paise" />,
    },
  ];

  return (
    <div className="wealth stack-lg">
      <div className="page-toolbar">
        <span className="muted">SIPs, funds, gold, stocks and retirement contributions.</span>
        {canManage ? <Button onClick={() => setForm({ editing: null })}>Add investment</Button> : null}
      </div>

      <div className="stat-grid">
        <MetricCard
          label="Total Invested Principal"
          value={sumMoney(rows.map((r) => r.contributionAmount))}
          context="At cost. No market value or returns are shown."
        />
        <FinancialSummaryCard eyebrow="Recorded contributions" value={String(rows.length)} />
      </div>

      <Card className="stack-md">
        <h2 className="card-title">Asset allocation (at cost)</h2>
        {allocationQuery.isLoading ? (
          <LoadingState label="Loading allocation..." />
        ) : allocationQuery.isError ? (
          <WidgetError what="asset allocation" onRetry={() => void allocationQuery.refetch()} />
        ) : allocationQuery.data?.length ? (
          <ul className="wealth-allocation">
            {allocationQuery.data.map((item) => (
              <li key={item.type}>
                <strong>{typeLabel(item.type)}</strong>
                <span className="num">
                  <Amount value={item.amount} /> · {item.percentage.toFixed(1)}%
                </span>
                <span className="wealth-track" aria-hidden="true">
                  <span style={{ '--pct': `${Math.min(100, item.percentage)}%` } as CSSProperties} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState message="Your asset allocation appears once you add an investment." />
        )}
      </Card>

      <Card className="stack-md">
        <h2 className="card-title">Contributions ({rows.length})</h2>
        {rows.length ? (
          <DataTable
            caption="Investment contributions"
            noun="investments"
            cap={Infinity}
            rows={rows}
            columns={columns}
            rowKey={(r) => r.id ?? `${r.investmentDate}-${r.name}-${r.contributionAmount}`}
            rowLabel={label}
            initialSort={{ id: 'date', direction: 'desc' }}
            actions={
              canManage
                ? (row) => [
                    { id: 'edit', label: 'Edit', onSelect: () => setForm({ editing: row }) },
                    { id: 'delete', label: 'Delete', tone: 'danger', onSelect: () => setDeleting(row) },
                  ]
                : undefined
            }
          />
        ) : (
          <EmptyState message="No investments recorded yet." />
        )}
      </Card>

      {form ? (
        <InvestmentDrawer
          editing={form.editing}
          persons={persons}
          saving={saveMut.isPending}
          onClose={() => setForm(null)}
          onSave={(values) => saveMut.mutate(values)}
        />
      ) : null}
      {deleting?.id ? (
        <ConfirmDialog
          variant="danger"
          title={`Delete ${label(deleting)}?`}
          description="Permanently removes this contribution record."
          confirmLabel="Delete investment"
          pending={deleteMut.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => deleteMut.mutate(deleting.id!)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
