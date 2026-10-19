import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { createInvestment, getAssetAllocation, loadInvestments } from '../../services/api/investments';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Input, Select, FieldError } from '../../components/common/FormInput';
import { useToast } from '../../hooks';

const schema = z.object({ name: z.string().min(1, 'Name is required'), type: z.string().min(1), contributionAmount: z.string().min(1, 'Amount is required').refine((v) => Number(v) > 0, 'Enter an amount greater than 0'), investmentDate: z.string().min(1, 'Date is required'), personId: z.string().optional(), notes: z.string().optional() });
type FormData = z.infer<typeof schema>;

export function InvestmentsPage() {
  const client = useQueryClient(); const { toast, show, clear } = useToast();
  const query = useQuery({ queryKey: ['investments'], queryFn: loadInvestments });
  const allocationQuery = useQuery({ queryKey: ['investment-allocation'], queryFn: getAssetAllocation });
  const form = useForm<FormData>({ defaultValues: { investmentDate: new Date().toISOString().slice(0, 10) } });
  const create = useMutation({ mutationFn: (values: FormData) => createInvestment({ name: values.name, type: values.type, contributionAmount: Number(values.contributionAmount), investmentDate: values.investmentDate, personId: values.personId || undefined, notes: values.notes || undefined }), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['investments'] }); await client.invalidateQueries({ queryKey: ['investment-allocation'] }); form.reset({ investmentDate: new Date().toISOString().slice(0, 10) }); show('Investment added successfully.'); }, onError: (e: Error) => show(e.message, 'error') });
  if (query.isLoading) return <LoadingState />; if (query.isError || !query.data) return <ErrorState message="Unable to load investments." onRetry={() => query.refetch()} />;
  const { rows, persons } = query.data;
  const submit = (values: FormData) => { const parsed = schema.safeParse(values); if (!parsed.success) { show(parsed.error.issues[0]?.message || 'Check the form.', 'error'); return; } create.mutate(parsed.data); };
  return <div className="stack-lg"><PageTitle title="Investments & Asset Allocation" />
    <Card>
      <div className="section-heading mb-3"><h3>Asset Allocation</h3></div>
      {allocationQuery.data && allocationQuery.data.length > 0 ? (
        <div className="grid-2">
          {allocationQuery.data.map((item) => (
            <div key={item.type} className="card-sub p-3 border rounded bg-slate-50">
              <div className="flex-between">
                <strong>{item.type}</strong>
                <span className="font-bold">{item.percentage.toFixed(1)}%</span>
              </div>
              <div className="muted mt-1">₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
          ))}
        </div>
      ) : <div className="muted">No allocation data available.</div>}
    </Card>

    <Card><form className="form-grid" onSubmit={form.handleSubmit(submit)}><Input placeholder="Name" {...form.register('name')} /><Select {...form.register('type')}><option>MUTUAL_FUND</option><option>SIP</option><option>GOLD</option><option>STOCKS</option><option>RETIREMENT</option></Select><div><Input type="number" step="0.01" placeholder="Contribution amount" {...form.register('contributionAmount')} /><FieldError message={form.formState.errors.contributionAmount?.message} /></div><Input type="date" {...form.register('investmentDate')} /><Select {...form.register('personId')}><option value="">Person</option>{persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select><Input placeholder="Notes" {...form.register('notes')} /><Button type="submit" disabled={create.isPending}>{create.isPending ? 'Adding...' : 'Add Investment'}</Button></form></Card>
    <Card><div className="table-wrap"><table><thead><tr><th>Date</th><th>Name</th><th>Type</th><th>Amount</th></tr></thead><tbody>{rows.map((r, idx) => <tr key={`${r.investmentDate}-${r.name}-${r.type}-${idx}`}><td>{r.investmentDate}</td><td>{r.name}</td><td><span className="status-pill">{r.type}</span></td><td className="strong">₹{r.contributionAmount.toLocaleString('en-IN')}</td></tr>)}</tbody></table>{!rows.length ? <EmptyState message="No investments found." /> : null}</div></Card>
    {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}</div>;
}
