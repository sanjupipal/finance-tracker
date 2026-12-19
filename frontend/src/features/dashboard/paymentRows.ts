import { localDateISO } from '../../lib/format/localDate';
import type { CreditCard } from '../../services/api/creditCards';
import type { BillView, SafeToSpendResult } from '../../types/domain';

/** One line of the safe-to-spend breakdown. Amounts are the server's, never derived or summed here. */
export interface PaymentRow {
  key: string;
  kind: 'BILL' | 'CARD' | 'CARD_TOTAL';
  id: string;
  name: string;
  amount: number;
  /** Absent only on the all-cards total. */
  dueDate?: string;
  overdue: boolean;
  bill?: BillView;
  card?: CreditCard;
  /** The card has no statement balance, so the figure is its minimum due (as the server counts it). */
  minimumOnly?: boolean;
  /** Shown for information: the all-cards total already contains this amount. */
  inTotal?: boolean;
}

/** The next time `dueDay` comes round, for display only. */
function nextOccurrence(dueDay: number, today: Date): Date {
  const onDay = (month: number) => {
    const last = new Date(today.getFullYear(), month + 1, 0).getDate();
    return new Date(today.getFullYear(), month, Math.min(dueDay, last));
  };
  const thisMonth = onDay(today.getMonth());
  return localDateISO(thisMonth) < localDateISO(today) ? onDay(today.getMonth() + 1) : thisMonth;
}

/**
 * Bills and card dues in due-date order, overdue first. Card rows follow the server's own rules
 * (`SafeToSpendCalculator`). Where they cannot be matched to the server figure (cards not loaded,
 * or a member filter the client cannot apply), one "Credit card dues" row carries the server total.
 */
export function buildPaymentRows({
  safeToSpend,
  bills,
  cards,
  memberFiltered,
  today = new Date(),
}: {
  safeToSpend: SafeToSpendResult;
  bills: readonly BillView[];
  cards: readonly CreditCard[] | undefined;
  memberFiltered: boolean;
  today?: Date;
}): PaymentRow[] {
  const overdue = safeToSpend.overdueItems ?? [];
  const overdueIds = new Set(overdue.map((item) => `${item.kind}:${item.id}`));

  const rows: PaymentRow[] = bills.map((bill) => ({
    key: `BILL:${bill.id}`,
    kind: 'BILL',
    id: bill.id,
    name: bill.name,
    amount: bill.amount,
    dueDate: bill.nextDueDate,
    overdue: bill.daysUntilDue < 0 || overdueIds.has(`BILL:${bill.id}`),
    bill,
  }));

  for (const item of overdue) {
    const key = `${item.kind}:${item.id}`;
    if (rows.some((row) => row.key === key)) continue;
    rows.push({
      key,
      kind: item.kind,
      id: item.id,
      name: item.name,
      amount: item.amount,
      dueDate: item.dueDate,
      overdue: true,
      card: item.kind === 'CARD' ? cards?.find((card) => card.id === item.id) : undefined,
    });
  }

  let cardRows = rows.filter((row) => row.kind === 'CARD').length;
  if (cards && !memberFiltered && safeToSpend.unpaidCardDues > 0) {
    const horizon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + safeToSpend.windowDays);
    // A card whose account already has a bill in the window is counted once, as that bill.
    const billAccounts = new Set(bills.map((bill) => bill.accountId).filter(Boolean));
    for (const card of cards) {
      if (card.status?.toUpperCase() !== 'ACTIVE' || !card.dueDay || overdueIds.has(`CARD:${card.id}`)) continue;
      if (card.accountId && billAccounts.has(card.accountId)) continue;
      const statement = card.statementBalance ?? 0;
      const amount = statement > 0 ? statement : (card.minDue ?? 0);
      const due = nextOccurrence(card.dueDay, today);
      // As on the server: a statement with no billing day is owed whenever it falls due.
      const undatedStatement = statement > 0 && !card.billingCycleDay;
      if (amount <= 0 || (!undatedStatement && localDateISO(due) > localDateISO(horizon))) continue;
      cardRows += 1;
      rows.push({
        key: `CARD:${card.id}`,
        kind: 'CARD',
        id: card.id,
        name: card.cardName,
        amount,
        dueDate: localDateISO(due),
        overdue: false,
        card,
        minimumOnly: statement <= 0,
      });
    }
  }

  rows.sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));

  if (safeToSpend.unpaidCardDues > 0 && (memberFiltered || !cards || cardRows === 0)) {
    for (const row of rows) if (row.kind === 'CARD') row.inTotal = true;
    rows.push({
      key: 'CARD_TOTAL',
      kind: 'CARD_TOTAL',
      id: 'card-total',
      name: 'Credit card dues',
      amount: safeToSpend.unpaidCardDues,
      overdue: false,
    });
  }
  return rows;
}
