import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { CheckIcon } from '../../components/ui/icons';
import { useAuthorization } from '../../security/useAuthorization';

export interface SetupSteps {
  balances: boolean;
  income: boolean;
  expense: boolean;
  budget: boolean;
}

/**
 * Whether the checklist is on screen. It starts for an account with nothing in it and stays until
 * every step is done or it is dismissed. Only that flag is stored, per user; no figures.
 */
export function useSetupChecklist(userId: string, isNew: boolean, steps: SetupSteps | undefined) {
  const key = `finance-tracker-setup-${userId}`;
  // Read on every render (the user id can arrive after the first); `render` redraws after a dismiss.
  const [, render] = useState(0);
  const state = window.localStorage.getItem(key);
  const complete = steps !== undefined && Object.values(steps).every(Boolean);

  useEffect(() => {
    if (isNew) window.localStorage.setItem(key, 'active');
  }, [isNew, key]);

  return {
    visible: isNew || (state === 'active' && steps !== undefined && !complete),
    dismiss: () => {
      window.localStorage.setItem(key, 'dismissed');
      render((n) => n + 1);
    },
  };
}

export function SetupChecklist({
  steps,
  onSetBalances,
  onAddIncome,
  onAddExpense,
  onDismiss,
}: {
  steps: SetupSteps;
  onSetBalances: () => void;
  onAddIncome: () => void;
  onAddExpense: () => void;
  /** Offered only once balances are in. */
  onDismiss?: () => void;
}) {
  const { can, canAccessPath } = useAuthorization();
  const add = can('transactions.create');
  const list = [
    {
      done: steps.balances,
      title: 'Add your bank balances',
      detail: "Needed to work out what's safe to spend.",
      action: can('accounts.manage') ? <Button onClick={onSetBalances}>Set balances</Button> : null,
    },
    {
      done: steps.income,
      title: 'Add your income',
      detail: 'Salary or other money coming in.',
      action: add ? <Button variant="secondary" onClick={onAddIncome}>Add income</Button> : null,
    },
    {
      done: steps.expense,
      title: 'Add a first expense',
      detail: 'Anything you have spent this month.',
      action: add ? <Button variant="secondary" onClick={onAddExpense}>Add expense</Button> : null,
    },
    {
      done: steps.budget,
      title: 'Set a monthly budget',
      detail: 'Get warned before you overspend.',
      action: canAccessPath('/planning?tab=budgets') ? (
        <Link to="/planning?tab=budgets" className="btn btn-secondary">Set budget</Link>
      ) : null,
    },
  ];
  const done = list.filter((step) => step.done).length;

  return (
    <section className="card setup-card" aria-labelledby="setup-heading">
      <div className="dash-card-head">
        <h2 id="setup-heading">Set up your household in 4 steps</h2>
        <span className="scope-chip">{done} of 4 done</span>
      </div>
      <ol className="setup-list">
        {list.map((step, index) => (
          <li key={step.title}>
            <span className={step.done ? 'setup-dot done' : 'setup-dot'} aria-hidden="true">
              {step.done ? <CheckIcon /> : index + 1}
            </span>
            <span className="att-text">
              <strong>{step.title}</strong>
              <span className="muted">{step.done ? 'Done' : step.detail}</span>
            </span>
            {step.done ? null : step.action}
          </li>
        ))}
      </ol>
      {onDismiss ? (
        <Button variant="ghost" onClick={onDismiss}>
          Dismiss checklist
        </Button>
      ) : null}
    </section>
  );
}
