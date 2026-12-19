import { Link } from 'react-router-dom';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { DateText } from '../../components/ui/DateText';
import { InlineAlert } from '../../components/ui/Feedback';
import { StatusPill } from '../../components/ui/StatusPill';
import { formatAmount } from '../../lib/format/amount';
import { formatShortDate } from '../../lib/format/date';
import { useAuthorization } from '../../security/useAuthorization';
import type { CreditCard } from '../../services/api/creditCards';
import type { BillView, DashboardOverview, SafeToSpendResult } from '../../types/domain';
import { GatedLink } from './GatedLink';
import { buildPaymentRows, type PaymentRow } from './paymentRows';
import { WidgetBody, WidgetCard, type WidgetQuery } from './WidgetCard';

const MAX_ROWS = 4;

function namesList(names: string[]): string {
  const shown = names.slice(0, 2).join(', ');
  return names.length > 2 ? `${shown} and ${names.length - 2} more` : shown;
}

interface Actions {
  onSetBalances: () => void;
  onPayBill: (bill: BillView) => void;
  onPayCard: (card: CreditCard) => void;
  onAskWhy: () => void;
}

export function SafeToSpendCard({
  overview,
  cards,
  memberFiltered,
  scope,
  ...actions
}: Actions & {
  overview: WidgetQuery<DashboardOverview>;
  cards: CreditCard[] | undefined;
  memberFiltered: boolean;
  scope: string;
}) {
  const days = overview.data?.safeToSpend.windowDays;
  return (
    <WidgetCard
      area="sts"
      className="sts-card"
      title={days ? `Safe to spend · next ${days} days` : 'Safe to spend'}
      scope={scope}
    >
      <WidgetBody query={overview} what="safe to spend" rows={5}>
        {(data) => (
          <SafeToSpendBody
            result={data.safeToSpend}
            bills={data.upcomingBills}
            cards={cards}
            memberFiltered={memberFiltered}
            {...actions}
          />
        )}
      </WidgetBody>
    </WidgetCard>
  );
}

function SafeToSpendBody({
  result,
  bills,
  cards,
  memberFiltered,
  onSetBalances,
  onPayBill,
  onPayCard,
  onAskWhy,
}: Actions & {
  result: SafeToSpendResult;
  bills: BillView[];
  cards: CreditCard[] | undefined;
  memberFiltered: boolean;
}) {
  const { can } = useAuthorization();
  const canManageAccounts = can('accounts.manage');
  const backed = result.mode === 'BALANCE_BACKED';
  const configured = result.mode !== 'UNCONFIGURED' && result.safeToSpend !== null;

  const allRows = buildPaymentRows({ safeToSpend: result, bills, cards, memberFiltered });
  // Without a figure there is nothing to break down, but a missed payment must still be seen.
  const rows = configured ? allRows : allRows.filter((row) => row.overdue);
  const overdueCount = rows.filter((row) => row.overdue).length;
  const shown = rows.slice(0, Math.max(MAX_ROWS, overdueCount));
  const hidden = rows.slice(shown.length);

  const setBalances = canManageAccounts ? (
    <Button variant="secondary" onClick={onSetBalances}>
      Set balances
    </Button>
  ) : undefined;

  return (
    <>
      {configured ? (
        <div className="sts-figure">
          <Amount value={result.safeToSpend} tone={result.deficit ? 'negative' : undefined} />
        </div>
      ) : (
        <div className="sts-setup">
          <p>Add your bank balances to see what&apos;s safe to spend.</p>
          {canManageAccounts ? <Button onClick={onSetBalances}>Set balances</Button> : null}
        </div>
      )}
      {configured && result.deficit ? (
        <p className="text-negative sts-note">
          {backed
            ? 'Upcoming payments exceed your balances by '
            : 'Upcoming payments and spending exceed your income by '}
          {formatAmount(Math.abs(result.safeToSpend ?? 0))}
        </p>
      ) : null}
      {backed && result.partialBalanceCoverage ? (
        <InlineAlert variant="warning" action={setBalances}>
          Partial: no balance for {namesList(result.untrackedAccounts)}
        </InlineAlert>
      ) : null}
      {result.mode === 'CASHFLOW_ESTIMATE' ? (
        <>
          <InlineAlert variant="warning" action={setBalances}>
            Estimate: add account balances for an exact figure
          </InlineAlert>
          <p className="muted sts-note">{result.explanation}</p>
        </>
      ) : null}
      {(result.overdueAmount ?? 0) > 0 ? (
        <p className="text-negative sts-note">
          Overdue: {formatAmount(result.overdueAmount)}
          {configured ? ', already counted in this figure' : ''}
        </p>
      ) : null}

      {backed || shown.length ? (
        <ul className="pay-rows" aria-label={configured ? 'How safe to spend is calculated' : 'Overdue payments'}>
          {backed ? (
            <li>
              <span className="pay-name">
                <strong>Bank &amp; wallet balances</strong>
                <span className="muted">
                  Balances you entered
                  {canManageAccounts ? (
                    <>
                      {' · '}
                      <button type="button" className="link-btn" onClick={onSetBalances}>
                        Update
                      </button>
                    </>
                  ) : null}
                </span>
              </span>
              <Figure sign={(result.liquidCash ?? 0) < 0 ? '' : '+'} value={result.liquidCash} />
            </li>
          ) : null}
          {shown.map((row) => (
            <PaymentLine key={row.key} row={row} onPayBill={onPayBill} onPayCard={onPayCard} />
          ))}
          {hidden.length ? (
            <li className="pay-more">
              <span>+ {hidden.length} more</span>
              <span className="inline-actions">
                {hidden.some((row) => row.kind === 'BILL') ? <GatedLink to="/planning?tab=bills">Bills</GatedLink> : null}
                {hidden.some((row) => row.kind !== 'BILL') ? (
                  <GatedLink to="/wealth?tab=cards">Credit Cards</GatedLink>
                ) : null}
              </span>
            </li>
          ) : null}
          {backed ? (
            <li className="pay-total">
              <span className="pay-name">
                <strong>Safe to spend</strong>
              </span>
              <Figure sign="=" value={result.safeToSpend} />
            </li>
          ) : null}
        </ul>
      ) : null}

      {can('assistant.access') && configured ? (
        <button type="button" className="dash-link sts-ask" onClick={onAskWhy}>
          Ask why
        </button>
      ) : null}
    </>
  );
}

function Figure({ sign, value }: { sign: string; value: number | null }) {
  return (
    <span className="pay-amount">
      {sign ? <span className="pay-sign">{`${sign}\u00a0`}</span> : null}
      <Amount value={value} />
    </span>
  );
}

function PaymentLine({
  row,
  onPayBill,
  onPayCard,
}: {
  row: PaymentRow;
  onPayBill: (bill: BillView) => void;
  onPayCard: (card: CreditCard) => void;
}) {
  const { can } = useAuthorization();
  const { bill, card } = row;
  const match = bill?.candidatePayments?.[0];
  const money = formatAmount(row.amount);
  const kind = row.kind === 'BILL' ? 'Bill' : row.minimumOnly ? 'Card minimum due' : 'Card statement';
  return (
    <li>
      <span className="pay-name">
        <strong title={row.name}>{row.name}</strong>
        {row.dueDate ? (
          <span className="muted">
            {kind} · due <DateText value={row.dueDate} />{' '}
            <StatusPill status={row.overdue ? 'OVERDUE' : 'DUE'} />
          </span>
        ) : (
          <span className="muted">All cards, within this window</span>
        )}
        {row.inTotal ? <span className="muted">Included in Credit card dues</span> : null}
        {match ? (
          <span className="muted">
            Match: {match.merchant} ({formatAmount(match.amount)}, {formatShortDate(match.txDate)})
          </span>
        ) : null}
      </span>
      {bill && can('bills.manage') ? (
        <Button
          variant="secondary"
          aria-label={
            match ? `Confirm Match for ${row.name}, ${money}` : `Mark paid: ${row.name}, ${money}`
          }
          onClick={() => onPayBill(bill)}
        >
          {match ? 'Confirm Match' : 'Mark paid'}
        </Button>
      ) : card && can('creditcards.manage') ? (
        <Button variant="secondary" aria-label={`Pay ${row.name}, ${money}`} onClick={() => onPayCard(card)}>
          Pay
        </Button>
      ) : row.kind !== 'BILL' && can('creditcards.view') ? (
        <Link to="/wealth?tab=cards" className="btn btn-secondary">
          View card
        </Link>
      ) : null}
      {row.inTotal ? (
        <Figure sign="" value={row.amount} />
      ) : (
        <Figure sign={'\u2212'} value={row.amount} />
      )}
    </li>
  );
}
