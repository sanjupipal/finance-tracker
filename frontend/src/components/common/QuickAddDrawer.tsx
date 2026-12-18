import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useAssistant } from '../../context/AssistantContext';
import { useToast } from '../../hooks';
import { localDateISO } from '../../lib/format/localDate';
import { createTransaction, listAccounts, listCategories, listPersons } from '../../services/api/transactions';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import { ActionMenu } from '../ui/ActionMenu';
import { Button } from '../ui/Button';
import { Drawer } from '../ui/Dialog';
import { Field, Input, MAX_MONEY, MoneyInput, Select } from '../ui/Form';
import { ChevronDownIcon } from '../ui/icons';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Toast } from '../ui/Toast';
import { zodResolver } from '../ui/zodResolver';

const schema = z.object({
  amount: z
    .string()
    .min(1, 'Amount is required')
    .refine((v) => Number(v) > 0, 'Enter an amount greater than 0')
    .refine((v) => Number(v) <= MAX_MONEY, 'Enter an amount up to ₹1,00,00,00,000'),
  type: z.string().min(1),
  txDate: z.string().optional(),
  merchant: z.string().optional(),
  categoryId: z.string().optional(),
  personId: z.string().optional(),
  accountId: z.string().optional(),
  notes: z.string().optional(),
});

type QuickForm = z.infer<typeof schema>;

const MAIN_TYPES = [
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'INCOME', label: 'Income' },
] as const;

const OTHER_TYPES = [
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'REFUND', label: 'Refund' },
  { value: 'INVESTMENT', label: 'Investment' },
] as const;

/** A function, so the date is today's local date at the time of use. */
const blankForm = (type = 'EXPENSE'): QuickForm => ({
  type,
  amount: '',
  txDate: localDateISO(),
  merchant: '',
  categoryId: '',
  personId: '',
  accountId: '',
  notes: '',
});

export function QuickAddDrawer() {
  const { quickAddOpen, setQuickAddOpen, quickAddType } = useAssistant();
  const client = useQueryClient();
  const { toast, show, clear } = useToast();

  const catsQuery = useQuery({ queryKey: ['categories'], queryFn: listCategories, enabled: quickAddOpen });
  const personsQuery = useQuery({ queryKey: ['persons'], queryFn: listPersons, enabled: quickAddOpen });
  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: listAccounts, enabled: quickAddOpen });

  const form = useForm<QuickForm>({ resolver: zodResolver(schema), defaultValues: blankForm() });
  const { errors, isDirty } = form.formState;
  const type = useWatch({ control: form.control, name: 'type' });
  const otherType = OTHER_TYPES.find((option) => option.value === type);
  const amountRef = useRef<HTMLInputElement | null>(null);
  const amount = form.register('amount');
  const dirty = useRef(isDirty);
  dirty.current = isDirty;

  // On open: an untouched form is refreshed (today's date may have changed); a draft is kept.
  useEffect(() => {
    if (!quickAddOpen) return;
    if (!dirty.current) form.reset(blankForm(quickAddType ?? undefined));
    else if (quickAddType) form.setValue('type', quickAddType);
  }, [quickAddOpen, quickAddType, form]);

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
      await invalidateLedgerWrites(client);
      form.reset(blankForm());
      setQuickAddOpen(false);
      show('Transaction recorded.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const setType = (next: string) => form.setValue('type', next, { shouldDirty: true });

  return (
    <>
      <Drawer open={quickAddOpen} title="Add income / expense" onClose={() => setQuickAddOpen(false)} initialFocus={amountRef}>
        <form className="stack-md" noValidate onSubmit={form.handleSubmit((values) => createMut.mutate(values))}>
          <div className="quick-add-type">
            <SegmentedControl<string> label="Type" options={MAIN_TYPES} value={type} onChange={setType} />
            <ActionMenu
              label={otherType ? `Other type: ${otherType.label}` : 'Other type'}
              className={`btn btn-secondary${otherType ? ' is-selected' : ''}`}
              trigger={
                <>
                  {otherType ? otherType.label : 'Other type'}
                  <ChevronDownIcon />
                </>
              }
              items={OTHER_TYPES.map((option) => ({
                id: option.value,
                label: option.label,
                onSelect: () => setType(option.value),
              }))}
            />
          </div>
          <Field label="Amount" error={errors.amount?.message} required>
            <MoneyInput
              placeholder="0.00"
              {...amount}
              ref={(node: HTMLInputElement | null) => {
                amount.ref(node);
                amountRef.current = node;
              }}
            />
          </Field>
          <div className="grid-2">
            <Field label="Date">
              <Input type="date" {...form.register('txDate')} />
            </Field>
            <Field label="Merchant / Description">
              <Input placeholder="e.g. Swiggy, Salary, Rent" {...form.register('merchant')} />
            </Field>
          </div>
          <div className="grid-2">
            <Field label="Category">
              <Select {...form.register('categoryId')}>
                <option value="">Uncategorized</option>
                {(catsQuery.data || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Account">
              <Select {...form.register('accountId')}>
                <option value="">Select Account</option>
                {(accountsQuery.data || []).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Household Member">
            <Select {...form.register('personId')}>
              <option value="">Shared / Household</option>
              {(personsQuery.data || []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Notes">
            <Input placeholder="Optional note..." {...form.register('notes')} />
          </Field>
          <div className="inline-actions inline-actions-end">
            <Button variant="secondary" onClick={() => setQuickAddOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMut.isPending}>
              {createMut.isPending ? 'Saving...' : 'Save Transaction'}
            </Button>
          </div>
        </form>
      </Drawer>
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </>
  );
}
