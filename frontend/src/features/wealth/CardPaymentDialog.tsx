import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, MoneyInput, Select } from '../../components/ui/Form';
import { zodResolver } from '../../components/ui/zodResolver';
import { recordCardPayment, type CreditCard } from '../../services/api/creditCards';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import type { Account } from '../../types/domain';
import { positiveAmount } from '../planning/money';

const paymentSchema = z.object({ amount: positiveAmount, sourceAccountId: z.string() });
type PaymentForm = z.infer<typeof paymentSchema>;

/** The one card-payment dialog, opened from the dashboard and from Credit Cards. */
export function CardPaymentDialog({
  card,
  accounts,
  onClose,
  notify,
}: {
  card: CreditCard;
  accounts: ReadonlyArray<Pick<Account, 'id' | 'name' | 'accountType'>>;
  onClose: () => void;
  notify: (message: string, type?: 'success' | 'error') => void;
}) {
  const client = useQueryClient();
  const due = card.statementBalance && card.statementBalance > 0 ? card.statementBalance : (card.minDue ?? 0);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PaymentForm>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: due > 0 ? String(due) : '', sourceAccountId: '' },
  });
  const mutation = useMutation({
    mutationFn: ({ amount, sourceAccountId }: PaymentForm) =>
      recordCardPayment(card.id, { amount: Number(amount), sourceAccountId: sourceAccountId || undefined }),
    onSuccess: async () => {
      await invalidateLedgerWrites(client);
      notify('Card payment recorded.');
      onClose();
    },
    // The dialog stays open, so the amount is not lost.
    onError: (error: Error) => notify(error.message, 'error'),
  });
  return (
    <Dialog title={`Record payment to ${card.cardName}`} onClose={onClose}>
      <form className="stack-md" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        <p>
          Records a transfer (not counted as spending) and reduces this card&apos;s statement balance. This can&apos;t be
          undone.
        </p>
        <Field label="Payment amount" required error={errors.amount?.message}>
          <MoneyInput {...register('amount')} />
        </Field>
        <Field label="Paid from account">
          <Select {...register('sourceAccountId')}>
            <option value="">Not specified</option>
            {accounts
              .filter((account) => account.accountType !== 'CREDIT_CARD')
              .map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
          </Select>
        </Field>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Record payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
