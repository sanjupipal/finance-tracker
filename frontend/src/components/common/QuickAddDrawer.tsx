import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAssistant } from '../../context/AssistantContext';
import { createTransaction, listAccounts, listCategories, listPersons } from '../../services/api/transactions';
import { useToast } from '../../hooks';
import { Button, DetailDrawer, Toast } from './ui';
import { FormField, Input, Select } from './FormInput';

const schema = z.object({
  amount: z.string().min(1, 'Amount is required').refine((v) => Number(v) > 0, 'Enter an amount greater than 0'),
  type: z.string().min(1),
  txDate: z.string().optional(),
  merchant: z.string().optional(),
  categoryId: z.string().optional(),
  personId: z.string().optional(),
  accountId: z.string().optional(),
  notes: z.string().optional(),
});

type QuickForm = z.infer<typeof schema>;

export function QuickAddDrawer() {
  const { quickAddOpen, setQuickAddOpen } = useAssistant();
  const client = useQueryClient();
  const { toast, show, clear } = useToast();

  const catsQuery = useQuery({ queryKey: ['categories'], queryFn: listCategories, enabled: quickAddOpen });
  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons, enabled: quickAddOpen });
  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: listAccounts, enabled: quickAddOpen });

  const today = new Date().toISOString().slice(0, 10);
  const form = useForm<QuickForm>({ defaultValues: { type: 'EXPENSE', amount: '', txDate: today } });

  const createMut = useMutation({
    mutationFn: (v: QuickForm) =>
      createTransaction({
        amount: Number(v.amount),
        type: v.type,
        txDate: v.txDate ? `${v.txDate}T12:00:00` : undefined,
        merchant: v.merchant || undefined,
        categoryId: v.categoryId || undefined,
        personId: v.personId || undefined,
        accountId: v.accountId || undefined,
        notes: v.notes || undefined,
      }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['transactions'] }),
        client.invalidateQueries({ queryKey: ['transactions-search'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
        client.invalidateQueries({ queryKey: ['budgets'] }),
        client.invalidateQueries({ queryKey: ['zerobase'] }),
        client.invalidateQueries({ queryKey: ['insights'] }),
        client.invalidateQueries({ queryKey: ['net-worth'] }),
      ]);
      form.reset({ type: 'EXPENSE', amount: '', txDate: today, merchant: '', categoryId: '', personId: '', accountId: '', notes: '' });
      setQuickAddOpen(false);
      show('Transaction recorded.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const onSubmit = (values: QuickForm) => {
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      show(parsed.error.issues[0]?.message || 'Please check the form.', 'error');
      return;
    }
    createMut.mutate(parsed.data);
  };

  return (
    <>
      <DetailDrawer open={quickAddOpen} title="Add Transaction" onClose={() => setQuickAddOpen(false)}>
        <form className="stack-md" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="grid-2">
            <FormField label="Amount (₹)" error={form.formState.errors.amount?.message}>
              <Input type="number" step="0.01" placeholder="0.00" {...form.register('amount')} autoFocus />
            </FormField>
            <FormField label="Type">
              <Select {...form.register('type')}>
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
                <option value="TRANSFER">Transfer</option>
                <option value="REFUND">Refund</option>
                <option value="INVESTMENT">Investment</option>
              </Select>
            </FormField>
          </div>
          <div className="grid-2">
            <FormField label="Date">
              <Input type="date" {...form.register('txDate')} />
            </FormField>
            <FormField label="Merchant / Description">
              <Input placeholder="e.g. Swiggy, Salary, Rent" {...form.register('merchant')} />
            </FormField>
          </div>
          <div className="grid-2">
            <FormField label="Category">
              <Select {...form.register('categoryId')}>
                <option value="">Uncategorized</option>
                {(catsQuery.data || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Account">
              <Select {...form.register('accountId')}>
                <option value="">Select Account</option>
                {(accountsQuery.data || []).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </FormField>
          </div>
          <FormField label="Household Member">
            <Select {...form.register('personId')}>
              <option value="">Shared / Household</option>
              {(personsQuery.data || []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Notes">
            <Input placeholder="Optional note..." {...form.register('notes')} />
          </FormField>
          <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => setQuickAddOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? 'Saving...' : 'Save Transaction'}
            </Button>
          </div>
        </form>
      </DetailDrawer>
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </>
  );
}
