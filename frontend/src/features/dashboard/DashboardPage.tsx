import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PeriodSelector, type PeriodType, type PeriodValue } from '../../components/ui/PeriodSelector';
import { Toast } from '../../components/ui/Toast';
import { useMediaQuery } from '../../components/ui/useMediaQuery';
import { useAssistant } from '../../context/AssistantContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks';
import { formatShortDate } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';
import { useAuthorization } from '../../security/useAuthorization';
import { getBudgets } from '../../services/api/budgets';
import { getCreditCards, type CreditCard } from '../../services/api/creditCards';
import { dashboardKeys, getInboxSummary, loadDashboardOverview } from '../../services/api/dashboard';
import { listPersons } from '../../services/api/transactions';
import type { BillView, DashboardOverview } from '../../types/domain';
import { BudgetsAtRiskCard } from './BudgetsAtRiskCard';
import { NeedsAttentionList } from './NeedsAttentionList';
import { NetWorthCard } from './NetWorthCard';
import { CardPaymentDialog } from '../wealth/CardPaymentDialog';
import { BillPaidDialog } from './PaymentDialogs';
import { PeriodMetrics } from './PeriodMetrics';
import { describePeriod, periodLabel } from './periodText';
import { QuickBalanceDialog } from './QuickBalanceDialog';
import { RecentTransactionsCard } from './RecentTransactionsCard';
import { SafeToSpendCard } from './SafeToSpendCard';
import { SetupChecklist, useSetupChecklist, type SetupSteps } from './SetupChecklist';
import { SpendingByCategoryCard } from './SpendingByCategoryCard';

/** The `lg` breakpoint (DESIGN_SYSTEM.md section 6). */
const TWO_COLUMNS = '(min-width: 1024px)';

function setupSteps(data: DashboardOverview, budgetCount: number): SetupSteps {
  return {
    balances: data.safeToSpend.liquidCash !== null || data.accounts.some((a) => a.currentBalance !== null),
    income: data.summary.income > 0 || data.recent.some((row) => row.type === 'INCOME'),
    expense: data.summary.expense > 0 || data.recent.some((row) => row.type === 'EXPENSE'),
    budget: budgetCount > 0,
  };
}

export function DashboardPage() {
  const { toast, show, clear } = useToast();
  const { setUiContext, openAssistantWithPrompt, openQuickAdd } = useAssistant();
  const { can } = useAuthorization();
  const { user } = useAuth();
  const wide = useMediaQuery(TWO_COLUMNS);
  const [searchParams, setSearchParams] = useSearchParams();

  const periodType = (searchParams.get('period') || 'MONTH') as PeriodType;
  const periodValue = searchParams.get('value') || '';
  const personId = searchParams.get('person') || 'ALL';
  const fromDate = searchParams.get('from') || '';
  const toDate = searchParams.get('to') || '';
  const month = localDateISO().slice(0, 7);

  const [dialog, setDialog] = useState<
    { type: 'balances' } | { type: 'bill'; bill: BillView } | { type: 'card'; card: CreditCard } | null
  >(null);
  const closeDialog = () => setDialog(null);
  const setBalances = () => setDialog({ type: 'balances' });

  const context = {
    personId: personId === 'ALL' ? undefined : personId,
    periodType,
    yearMonth: periodType === 'MONTH' && periodValue ? periodValue : undefined,
    fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
    toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
  };

  useEffect(() => {
    setUiContext({
      personId: personId === 'ALL' ? undefined : personId,
      periodType,
      yearMonth: periodType === 'MONTH' && periodValue ? periodValue : undefined,
      fromDate: periodType === 'CUSTOM' && fromDate ? fromDate : undefined,
      toDate: periodType === 'CUSTOM' && toDate ? toDate : undefined,
      sourceRoute: '/',
    });
  }, [personId, periodType, periodValue, fromDate, toDate, setUiContext]);

  const overviewParams = {
    periodType,
    value: periodValue || undefined,
    fromDate: context.fromDate,
    toDate: context.toDate,
    personId: context.personId,
  };
  const overview = useQuery({
    queryKey: dashboardKeys.overview(overviewParams),
    queryFn: () => loadDashboardOverview(overviewParams),
    staleTime: 20_000,
    placeholderData: keepPreviousData,
  });
  const persons = useQuery({ queryKey: ['persons'], queryFn: listPersons, enabled: can('reference.view') });
  const inbox = useQuery({
    queryKey: dashboardKeys.inbox,
    queryFn: getInboxSummary,
    enabled: can('transactions.review'),
  });
  const budgets = useQuery({
    queryKey: dashboardKeys.budgets(month),
    queryFn: () => getBudgets(month),
    enabled: can('budgets.view'),
  });
  const cards = useQuery({
    queryKey: dashboardKeys.creditCards,
    queryFn: getCreditCards,
    enabled: can('creditcards.view'),
  });

  const data = overview.data;
  const scope =
    personId === 'ALL'
      ? 'Household'
      : personId === 'SHARED'
        ? 'Shared only'
        : (persons.data?.find((person) => person.id === personId)?.name ?? 'One member');

  // Onboarding is judged on the whole household only: a filtered view can be empty for any account.
  const whole = personId === 'ALL' && data !== undefined && !overview.isPlaceholderData;
  const steps = whole && budgets.data ? setupSteps(data, budgets.data.length) : undefined;
  const empty =
    whole &&
    data.recent.length === 0 &&
    data.safeToSpend.liquidCash === null &&
    data.accounts.every((account) => account.currentBalance === null);
  const isNew = Boolean(empty && budgets.data && budgets.data.length === 0);
  // Until budgets answer, an empty-looking account keeps its skeletons rather than flashing zeros.
  const undecided = Boolean(empty && budgets.data === undefined && !budgets.isError);
  const checklist = useSetupChecklist(user?.id ?? 'anonymous', isNew, steps);

  const setPeriod = (next: PeriodValue) => {
    const params = new URLSearchParams(searchParams);
    params.set('period', next.periodType);
    params.delete('value');
    for (const [key, value] of [['from', next.fromDate], ['to', next.toDate]] as const) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    setSearchParams(params, { replace: true });
  };
  const setMember = (id: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('person', id);
    setSearchParams(params, { replace: true });
  };

  const period = data ? describePeriod(data.period) : undefined;
  const shownOverview = undecided ? { ...overview, data: undefined } : overview;

  const safeToSpend = (
    <SafeToSpendCard
      overview={shownOverview}
      cards={cards.data}
      memberFiltered={personId !== 'ALL'}
      scope={personId === 'ALL' ? 'Household-wide bills' : `${scope} · household-wide bills`}
      onSetBalances={setBalances}
      onPayBill={(bill) => setDialog({ type: 'bill', bill })}
      onPayCard={(card) => setDialog({ type: 'card', card })}
      onAskWhy={() => openAssistantWithPrompt('Explain my safe-to-spend figure.', context)}
    />
  );
  const attention = (
    <NeedsAttentionList
      overview={shownOverview}
      inbox={inbox}
      budgets={budgets}
      onSetBalances={setBalances}
    />
  );
  const netWorth = <NetWorthCard overview={shownOverview} scope={scope} onSetBalances={setBalances} />;
  // Two columns are balanced by listing net worth with the status cards on the right.
  const metrics = (
    <div className="dash-metrics" data-area="kpis">
      <PeriodMetrics overview={shownOverview} scope={scope} />
      {wide ? null : netWorth}
    </div>
  );
  const budgetsAtRisk = (
    <BudgetsAtRiskCard budgets={budgets} yearMonth={month} />
  );
  const categories = (
    <SpendingByCategoryCard overview={shownOverview} scope={scope} personId={personId} />
  );
  const recent = (
    <RecentTransactionsCard
      overview={shownOverview}
      scope={scope}
      onAddExpense={() => openQuickAdd('EXPENSE')}
    />
  );

  return (
    <div className="dashboard stack-lg">
      <header className="page-header">
        <div>
          <div className="eyebrow">Overview</div>
          <h1>Dashboard</h1>
          {data && period ? (
            <p>
              {periodLabel(data.period)} · {formatShortDate(data.period.startDate)} to {formatShortDate(data.period.endDate)}
              {period.partial ? ', so far' : ''}
              {overview.isFetching && overview.isPlaceholderData ? ' · Refreshing…' : ''}
            </p>
          ) : null}
        </div>
        <PeriodSelector
          value={{ periodType, fromDate, toDate }}
          onChange={setPeriod}
          members={persons.data}
          memberId={personId}
          onMemberChange={setMember}
        />
      </header>

      {checklist.visible && steps ? (
        <SetupChecklist
          steps={steps}
          onSetBalances={setBalances}
          onAddIncome={() => openQuickAdd('INCOME')}
          onAddExpense={() => openQuickAdd('EXPENSE')}
          onDismiss={steps.balances ? checklist.dismiss : undefined}
        />
      ) : null}

      {isNew ? null : wide ? (
        // Two independent stacks, so a short card never leaves a hole beside a tall one.
        <div className="dash-grid dash-columns">
          <div className="dash-col">
            {safeToSpend}
            {metrics}
            {categories}
          </div>
          <div className="dash-col">
            {attention}
            {budgetsAtRisk}
            {netWorth}
            {recent}
          </div>
        </div>
      ) : (
        // DOM order is visual order on one column: attention follows safe to spend (spec D0).
        <div className="dash-grid">
          {safeToSpend}
          {attention}
          {metrics}
          {budgetsAtRisk}
          {categories}
          {recent}
        </div>
      )}

      {dialog?.type === 'balances' ? (
        <QuickBalanceDialog accounts={data?.accounts ?? []} onClose={closeDialog} />
      ) : null}
      {dialog?.type === 'bill' ? <BillPaidDialog bill={dialog.bill} onClose={closeDialog} notify={show} /> : null}
      {dialog?.type === 'card' ? (
        <CardPaymentDialog card={dialog.card} accounts={data?.accounts ?? []} onClose={closeDialog} notify={show} />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
