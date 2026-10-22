import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { contributeGoal, createGoal, listGoals } from '../../services/api/goals';
import { Button, Card, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { FieldError, Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';

const createSchema = z.object({ name: z.string().min(1, 'Goal name is required'), targetAmount: z.string().min(1, 'Target is required').refine((v) => Number(v) > 0, 'Enter a positive target'), monthlyContribution: z.string().optional() });
type CreateData = z.infer<typeof createSchema>;

export function GoalsPage() {
  const client = useQueryClient(); const { toast, show, clear } = useToast(); const [contribution, setContribution] = useState<Record<string, string>>({});
  const query = useQuery({ queryKey: ['goals'], queryFn: listGoals });
  const form = useForm<CreateData>({ defaultValues: { name: '', targetAmount: '', monthlyContribution: '' } });
  const create = useMutation({ mutationFn: (data: CreateData) => createGoal({ name: data.name, targetAmount: Number(data.targetAmount), monthlyContribution: data.monthlyContribution ? Number(data.monthlyContribution) : undefined }), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['goals'] }); await client.invalidateQueries({ queryKey: ['dashboard'] }); form.reset(); show('Goal created successfully.'); }, onError: (e: Error) => show(e.message, 'error') });
  const add = useMutation({ mutationFn: ({ id, amount }: { id: string; amount: string }) => contributeGoal(id, Number(amount)), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['goals'] }); await client.invalidateQueries({ queryKey: ['dashboard'] }); show('Goal contribution added.'); }, onError: (e: Error) => show(e.message, 'error') });
  if (query.isLoading) return <LoadingState />; if (query.isError || !query.data) return <ErrorState message="Unable to load goals." onRetry={() => query.refetch()} />;
  const submit = (values: CreateData) => { const parsed = createSchema.safeParse(values); if (!parsed.success) { show(parsed.error.issues[0]?.message || 'Check the form.', 'error'); return; } create.mutate(parsed.data); };
  return <div className="stack-lg"><PageTitle title="Goals" /><Card><form className="form-grid" onSubmit={form.handleSubmit(submit)}>
    <div><Input placeholder="Goal name" {...form.register('name')} /><FieldError message={form.formState.errors.name?.message} /></div>
    <div><Input type="number" step="0.01" placeholder="Target" {...form.register('targetAmount')} /><FieldError message={form.formState.errors.targetAmount?.message} /></div>
    <div><Input type="number" step="0.01" placeholder="Monthly" {...form.register('monthlyContribution')} /><FieldError message={form.formState.errors.monthlyContribution?.message} /></div>
    <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Adding...' : 'Add Goal'}</Button>
  </form></Card>
    <div className="goal-grid">{query.data.map((goal) => { const progress = goal.targetAmount ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100) : 0; return <Card key={goal.id}><div className="goal-name">{goal.name}</div><div className="muted">₹{goal.currentAmount.toLocaleString('en-IN')} of ₹{goal.targetAmount.toLocaleString('en-IN')}</div><div className="progress big"><div style={{ width: `${progress}%` }} /></div><div className="goal-progress-label">{progress.toFixed(0)}% funded</div><div className="inline-form"><Input type="number" step="0.01" placeholder="Contribute" value={contribution[goal.id] || ''} onChange={(e) => setContribution((current) => ({ ...current, [goal.id]: e.target.value }))} /><Button onClick={() => { const amount = contribution[goal.id] || ''; if (Number(amount) <= 0) { show('Enter a contribution greater than 0.', 'error'); return; } add.mutate({ id: goal.id, amount }); setContribution((current) => ({ ...current, [goal.id]: '' })); }} disabled={add.isPending}>Add</Button></div></Card>; })}</div>
    {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}</div>;
}
