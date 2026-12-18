import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { formatAmount } from '../../lib/format/amount';
import { formatShortDate } from '../../lib/format/date';
import { markBillPaid } from '../../services/api/bills';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import type { BillView } from '../../types/domain';

type Notify = (message: string, type?: 'success' | 'error') => void;

/** Mark paid and Confirm Match always confirm first: there is no unpay API, so no Undo. */
export function BillPaidDialog({ bill, onClose, notify }: { bill: BillView; onClose: () => void; notify: Notify }) {
  const client = useQueryClient();
  const match = bill.candidatePayments?.[0];
  const money = formatAmount(bill.amount, { precision: 'paise' });
  const mutation = useMutation({
    mutationFn: () => markBillPaid(bill.id, match?.id),
    onSuccess: async () => {
      await Promise.all([invalidateLedgerWrites(client), client.invalidateQueries({ queryKey: ['bills'] })]);
      notify('Bill marked as paid.');
      onClose();
    },
    onError: (error: Error) => {
      notify(error.message, 'error');
      onClose();
    },
  });
  return (
    <ConfirmDialog
      title={match ? `Confirm the payment for ${bill.name}?` : `Mark ${bill.name}, ${money}, as paid?`}
      description={
        match
          ? `Records ${match.merchant}, ${formatAmount(match.amount, { precision: 'paise' })} on ${formatShortDate(match.txDate)}, as the payment for ${bill.name} and moves the bill to its next due date. This can't be undone.`
          : `Marks ${bill.name} paid and moves it to its next due date. This can't be undone.`
      }
      confirmLabel={match ? 'Confirm payment' : 'Mark as paid'}
      pending={mutation.isPending}
      onConfirm={() => mutation.mutate()}
      onCancel={onClose}
    />
  );
}
