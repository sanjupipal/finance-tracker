// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  renderWithProviders,
  settle,
  typeInto,
  waitFor,
} from '../security/helpers';
import { BillsPanel } from '../../src/features/planning/BillsPanel';
import { BudgetsPanel } from '../../src/features/planning/BudgetsPanel';
import { GoalsPanel } from '../../src/features/planning/GoalsPanel';
import { AccountsPanel } from '../../src/features/wealth/AccountsPanel';
import { CreditCardsPanel } from '../../src/features/wealth/CreditCardsPanel';

afterEach(cleanup);

const BILL = {
  id: 'b1',
  name: 'Sample Internet',
  amount: 999,
  variableAmount: false,
  cadence: 'MONTHLY',
  nextDueDate: '2026-12-24',
  autoPay: false,
  status: 'UPCOMING',
  daysUntilDue: 6,
  candidatePaymentTxIds: ['tx-9'],
  candidatePayments: [{ id: 'tx-9', txDate: '2026-12-17 10:00:00', merchant: 'Sample ISP', amount: 999 }],
};

const CARD = {
  id: 'c1',
  cardName: 'Sample Gold',
  bankName: 'Sample Bank',
  holderName: 'P01',
  cardNetwork: 'VISA',
  last4: '1234',
  annualFee: 0,
  status: 'ACTIVE',
  statementBalance: 4500,
  dueDay: 5,
  createdAt: '2026-01-01',
};

const dialog = (container: HTMLElement) => container.querySelector<HTMLElement>('[role="dialog"]');
const byName = (container: HTMLElement, name: string) =>
  container.querySelector<HTMLElement>(`[aria-label="${name}"]`);

async function press(element: HTMLElement | null) {
  expect(element).not.toBeNull();
  await act(async () => {
    element!.click();
  });
}

describe('bill actions', () => {
  it.each([
    ['Confirm Match, Sample Internet', '/api/v1/bills/b1/mark-paid', 'Confirm payment', '?transactionId=tx-9'],
    ['Skip, Sample Internet', '/api/v1/bills/b1/skip', 'Skip cycle', ''],
  ])('"%s" sends nothing until confirmed', async (action, path, confirm, search) => {
    const backend = installBackend({ fixtures: { '/api/v1/bills': [BILL], [path]: BILL } });
    const { container } = await renderWithProviders(<BillsPanel />);
    await waitFor(() => byName(container, action), 'bill row');
    await press(byName(container, action));

    expect(dialog(container)).not.toBeNull();
    expect(backend.find(path, 'POST')).toEqual([]);
    await clickButton(dialog(container)!, confirm);
    await settle(backend);
    expect(backend.find(path, 'POST').map((r) => r.search)).toEqual([search]);
  });
});

describe('budget summary', () => {
  it('shows the server planning income, labelled as configured income', async () => {
    installBackend({
      fixtures: {
        '/api/v1/budgets/zerobase': {
          totalIncome: 20000,
          configuredIncome: 90000,
          planningIncome: 90000,
          totalAllocated: 30000,
          unallocated: 60000,
        },
      },
    });
    const { container } = await renderWithProviders(<BudgetsPanel />);
    await waitFor(() => hasText(container, '₹90,000'), 'planning income');
    expect(hasText(container, 'Configured household income')).toBe(true);
    expect(dialog(container)).toBeNull();
  });

  it('copies the previous month', async () => {
    const backend = installBackend();
    const { container } = await renderWithProviders(<BudgetsPanel />);
    await waitFor(() => findButton(container, 'Copy previous month'), 'toolbar');
    await clickButton(container, 'Copy previous month');
    await settle(backend);
    expect(backend.find('/api/v1/budgets/copy-previous', 'POST')).toHaveLength(1);
  });
});

describe('forms', () => {
  it('an invalid goal shows inline errors, focuses the first one and saves nothing', async () => {
    const backend = installBackend();
    const { container } = await renderWithProviders(<GoalsPanel />);
    await waitFor(() => findButton(container, 'Create Savings Goal'), 'toolbar');
    expect(dialog(container)).toBeNull();
    await clickButton(container, 'Create Savings Goal');
    await clickButton(dialog(container)!, 'Add goal');

    await waitFor(() => hasText(container, 'Enter a goal name.'), 'inline error');
    const invalid = dialog(container)!.querySelectorAll('[aria-invalid="true"]');
    expect(invalid).toHaveLength(2);
    expect(document.activeElement).toBe(invalid[0]);
    expect(backend.find('/api/v1/goals', 'POST')).toEqual([]);
  });

  it('contributes to a goal', async () => {
    const goal = { id: 'g1', name: 'Sample Fund', targetAmount: 1000, currentAmount: 100, monthlyContribution: 0, status: 'ACTIVE' };
    const backend = installBackend({
      fixtures: { '/api/v1/goals': [goal], '/api/v1/goals/g1/contribute': goal },
    });
    const { container } = await renderWithProviders(<GoalsPanel />);
    await waitFor(() => findButton(container, 'Contribute'), 'goal card');
    await typeInto(container.querySelector<HTMLInputElement>('.plan-contribute input')!, '250');
    await clickButton(container, 'Contribute');
    await settle(backend);
    expect(backend.find('/api/v1/goals/g1/contribute', 'POST').map((r) => r.search)).toEqual(['?amount=250']);
  });

  it('an empty balance is not saved as zero', async () => {
    const backend = installBackend();
    const { container } = await renderWithProviders(<AccountsPanel />);
    await waitFor(() => byName(container, 'Update balance, HDFC Savings'), 'row');
    await press(byName(container, 'Update balance, HDFC Savings'));
    await typeInto(dialog(container)!.querySelector('input')!, '');
    await clickButton(dialog(container)!, 'Save balance');
    await waitFor(() => hasText(container, 'Enter an amount.'), 'inline error');
    expect(backend.find('/api/v1/accounts/A01/balance')).toEqual([]);
  });
});

describe('credit cards', () => {
  it('flags only the server-reported overdue card and records a payment', async () => {
    const backend = installBackend({
      fixtures: {
        '/api/v1/credit-cards': [CARD],
        '/api/v1/dashboard/safe-to-spend': {
          overdueItems: [{ kind: 'CARD', id: 'c1', name: 'Sample Gold', amount: 4500, dueDate: '2026-12-05' }],
        },
        '/api/v1/credit-cards/c1/record-payment': CARD,
      },
    });
    const { container } = await renderWithProviders(<CreditCardsPanel />);
    await waitFor(() => hasText(container, 'Overdue'), 'overdue pill');
    await press(byName(container, 'Pay, Sample Gold •••• 1234'));
    await clickButton(dialog(container)!, 'Record payment');
    await settle(backend);
    const [sent] = backend.find('/api/v1/credit-cards/c1/record-payment', 'POST');
    expect(JSON.parse(sent.body!)).toEqual({ amount: 4500 });
  });

  it('looks up which card to use', async () => {
    const backend = installBackend({ fixtures: { '/api/v1/credit-cards': [CARD] } });
    const { container } = await renderWithProviders(<CreditCardsPanel />);
    await waitFor(() => findButton(container, 'Find best card'), 'lookup');
    await clickButton(container, 'Find best card');
    await settle(backend);
    expect(backend.find('/api/v1/credit-cards/recommend').map((r) => r.search)).toEqual(['?category=DINING&amount=1500']);
  });
});
