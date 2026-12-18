import { useState } from 'react';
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
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FinancialSummaryCard,
  LoadingState,
  Toast,
} from '../../components/common/ui';
import { FormField, Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { formatINR } from '../../utils/format';
import { PermissionGuard } from '../../security/PermissionGuard';
import type { InvestmentView } from '../../types/domain';

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  type: z.string().min(1),
  contributionAmount: z.string().min(1, 'Amount is required').refine((v) => Number(v) > 0, 'Enter an amount greater than 0'),
  investmentDate: z.string().min(1, 'Date is required'),
  personId: z.string().optional(),
  notes: z.string().optional(),
});
type FormData = z.infer<typeof schema>;

export function InvestmentsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const [editing, setEditing] = useState<InvestmentView | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const query = useQuery({ queryKey: ['investments'], queryFn: loadInvestments });
  const allocationQuery = useQuery({ queryKey: ['investment-allocation'], queryFn: getAssetAllocation });

  const today = new Date().toISOString().slice(0, 10);
  const form = useForm<FormData>({ defaultValues: { type: 'MUTUAL_FUND', investmentDate: today } });

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['investments'] }),
      client.invalidateQueries({ queryKey: ['investment-allocation'] }),
      client.invalidateQueries({ queryKey: ['net-worth'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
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
      return editing?.id ? updateInvestment(editing.id, payload) : createInvestment(payload);
    },
    onSuccess: async () => {
      await invalidateAll();
      setEditing(null);
      form.reset({ name: '', type: 'MUTUAL_FUND', contributionAmount: '', investmentDate: today, personId: '', notes: '' });
      show(editing ? 'Investment updated.' : 'Investment recorded.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteInvestment(id),
    onSuccess: async () => {
      setDeleteId(null);
      await invalidateAll();
      show('Investment deleted.');
    },
    onError: (e: Error) => {
      setDeleteId(null);
      show(e.message, 'error');
    },
  });

  if (query.isLoading) return <LoadingState label="Loading investments..." />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load investments." onRetry={() => query.refetch()} />;
  }

  const { rows, persons } = query.data;
  const totalInvested = rows.reduce((sum, r) => sum + Number(r.contributionAmount || 0), 0);

  const submit = (values: FormData) => {
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      show(parsed.error.issues[0]?.message || 'Check the form.', 'error');
      return;
    }
    saveMut.mutate(parsed.data);
  };

  const startEdit = (row: InvestmentView) => {
    setEditing(row);
    form.reset({
      name: row.name,
      type: row.type,
      contributionAmount: String(row.contributionAmount),
      investmentDate: row.investmentDate,
      personId: row.personId || '',
      notes: row.notes || '',
    });
  };

  return (
    <div className="stack-lg">
      <div className="stat-grid">
        <FinancialSummaryCard
          eyebrow="Total Invested Principal"
          value={formatINR(totalInvested)}
          tone="positive"
          subtitle="Cost-basis contributions (no synthetic returns)"
        />
        <FinancialSummaryCard eyebrow="Recorded Contributions" value={String(rows.length)} subtitle="Across SIPs, funds, gold & stocks" />
      </div>

      <Card>
        <div className="section-heading">
          <h2>Asset Allocation (Cost Basis)</h2>
          <span>{allocationQuery.data?.length || 0} asset class(es)</span>
        </div>
        {allocationQuery.isError ? (
          <ErrorState message="Unable to load asset allocation." onRetry={() => allocationQuery.refetch()} />
        ) : allocationQuery.data && allocationQuery.data.length > 0 ? (
          <div className="grid-2 tabular">
            {allocationQuery.data.map((item) => (
              <div key={item.type} className="card-sub">
                <div className="flex-between">
                  <strong>{item.type}</strong>
                  <strong>{item.percentage.toFixed(1)}%</strong>
                </div>
                <div className="muted">{formatINR(item.amount)}</div>
                <div className="progress"><div style={{ width: `${Math.min(100, item.percentage)}%` }} /></div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="Add an investment below to see your asset allocation." />
        )}
      </Card>

      <PermissionGuard permission="investments.manage">
      <Card>
        <div className="section-heading">
          <h2>{editing ? `Edit Investment: ${editing.name}` : 'Record Investment Contribution'}</h2>
          {editing ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditing(null);
                form.reset({ name: '', type: 'MUTUAL_FUND', contributionAmount: '', investmentDate: today, personId: '', notes: '' });
              }}
            >
              Cancel Edit
            </Button>
          ) : null}
        </div>
        <form className="form-grid" onSubmit={form.handleSubmit(submit)}>
          <FormField label="Instrument / Fund Name" error={form.formState.errors.name?.message}>
            <Input placeholder="e.g. Nifty 50 Index Fund" {...form.register('name')} />
          </FormField>
          <FormField label="Asset Type">
            <Select {...form.register('type')}>
              <option>MUTUAL_FUND</option>
              <option>SIP</option>
              <option>GOLD</option>
              <option>STOCKS</option>
              <option>RETIREMENT</option>
            </Select>
          </FormField>
          <FormField label="Contribution (₹)" error={form.formState.errors.contributionAmount?.message}>
            <Input type="number" step="0.01" placeholder="10000" {...form.register('contributionAmount')} />
          </FormField>
          <FormField label="Date" error={form.formState.errors.investmentDate?.message}>
            <Input type="date" {...form.register('investmentDate')} />
          </FormField>
          <FormField label="Investor">
            <Select {...form.register('personId')}>
              <option value="">Shared / Household</option>
              {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Notes">
            <Input placeholder="Optional folio / remarks" {...form.register('notes')} />
          </FormField>
          <div style={{ alignSelf: 'end' }}>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : editing ? 'Update Investment' : 'Add Investment'}
            </Button>
          </div>
        </form>
      </Card>
      </PermissionGuard>

      <Card>
        <h2 className="card-title">Investment Ledger ({rows.length})</h2>
        {rows.length ? (
          <>
            <div className="table-wrap desktop-table-view tabular">
              <table>
                <thead>
                  <tr><th>Date</th><th>Name</th><th>Type</th><th>Investor</th><th>Amount</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => (
                    <tr key={r.id || `${r.investmentDate}-${r.name}-${idx}`}>
                      <td>{r.investmentDate}</td>
                      <td>
                        <strong>{r.name}</strong>
                        {r.notes ? <div className="muted">{r.notes}</div> : null}
                      </td>
                      <td><Badge>{r.type}</Badge></td>
                      <td>{persons.find((p) => p.id === r.personId)?.name || 'Household'}</td>
                      <td className="strong">{formatINR(r.contributionAmount)}</td>
                      <td className="inline-actions">
                        <PermissionGuard permission="investments.manage">
                          {r.id ? <Button variant="ghost" size="sm" onClick={() => startEdit(r)}>Edit</Button> : null}
                          {r.id ? <Button variant="danger" size="sm" onClick={() => setDeleteId(r.id!)}>Delete</Button> : null}
                        </PermissionGuard>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-card-list tabular">
              {rows.map((r, idx) => (
                <div key={r.id || idx} className="mobile-card-item">
                  <div className="mobile-card-row"><strong>{r.name}</strong><span className="strong">{formatINR(r.contributionAmount)}</span></div>
                  <div className="mobile-card-row muted"><span>{r.investmentDate} · {r.type}</span><span>{persons.find((p) => p.id === r.personId)?.name || 'Household'}</span></div>
                  {r.id ? (
                    <PermissionGuard permission="investments.manage">
                      <div className="inline-actions">
                        <Button variant="ghost" size="sm" onClick={() => startEdit(r)}>Edit</Button>
                        <Button variant="danger" size="sm" onClick={() => setDeleteId(r.id!)}>Delete</Button>
                      </div>
                    </PermissionGuard>
                  ) : null}
                </div>
              ))}
            </div>
          </>
        ) : <EmptyState message="No investments recorded yet." />}
      </Card>

      {deleteId ? (
        <ConfirmDialog
          title="Delete investment entry?"
          description="This permanently removes the investment contribution record from your portfolio."
          confirmLabel="Delete"
          onCancel={() => setDeleteId(null)}
          onConfirm={() => deleteMut.mutate(deleteId)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
