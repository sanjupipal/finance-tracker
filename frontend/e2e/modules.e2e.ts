import { expect, test, type Page } from '@playwright/test';
import { csrfHeaders, loginViaUi, registerViaUi, uniqueEmail } from './helpers';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const MONTH = new Date().toISOString().slice(0, 7);

/** Read endpoints behind every screen a signed-in USER can open. */
const USER_READS = [
  '/api/v1/auth/me',
  '/api/v1/dashboard/overview',
  `/api/v1/dashboard/summary?yearMonth=${MONTH}`,
  '/api/v1/dashboard/recent',
  '/api/v1/dashboard/goals',
  `/api/v1/dashboard/runway?yearMonth=${MONTH}`,
  `/api/v1/dashboard/forecast?yearMonth=${MONTH}`,
  '/api/v1/transactions',
  '/api/v1/transactions/review',
  '/api/v1/inbox/summary',
  '/api/v1/duplicates',
  `/api/v1/budgets?yearMonth=${MONTH}`,
  '/api/v1/goals',
  '/api/v1/bills',
  '/api/v1/bills/upcoming',
  '/api/v1/subscriptions',
  '/api/v1/investments',
  '/api/v1/investments/allocation',
  '/api/v1/credit-cards',
  '/api/v1/net-worth',
  '/api/v1/insights',
  '/api/v1/settings/categories',
  '/api/v1/settings/persons',
  '/api/v1/settings/accounts',
];

async function exerciseFinanceModules(page: Page, label: string) {
  for (const path of USER_READS) {
    const res = await page.request.get(path);
    expect.soft(res.status(), `${label} GET ${path}`).toBe(200);
  }

  const headers = await csrfHeaders(page.request, page.context());
  const tag = `${label}-${Date.now()}`;

  const person = await page.request.post('/api/v1/settings/person', { headers, data: { name: `Member ${tag}`, monthlyIncome: 50000 } });
  expect(person.status(), 'create person').toBe(201);
  const account = await page.request.post('/api/v1/settings/account', {
    headers,
    data: { name: `Acct ${tag}`, institution: 'Test Bank', accountType: 'SAVINGS', currentBalance: 10000, includeInSafeToSpend: true },
  });
  expect(account.status(), 'create account').toBe(201);
  const accountId: string = (await account.json()).id ?? (await account.json()).data?.id;

  const tx = await page.request.post('/api/v1/transactions', { headers, data: { amount: 1234.5, type: 'EXPENSE', merchant: `Shop ${tag}`, accountId } });
  expect(tx.status(), 'create transaction').toBe(201);
  const goal = await page.request.post('/api/v1/goals', { headers, data: { name: `Goal ${tag}`, targetAmount: 100000, monthlyContribution: 5000 } });
  expect(goal.status(), 'create goal').toBe(201);
  const categories = await (await page.request.get('/api/v1/settings/categories')).json();
  const categoryId: string = (categories.data ?? categories)[0].id;
  const budget = await page.request.post('/api/v1/budgets', { headers, data: { categoryId, yearMonth: MONTH, budgetAmount: 8000 } });
  expect([200, 201], 'create budget (upsert)').toContain(budget.status());
  const investment = await page.request.post('/api/v1/investments', {
    headers,
    data: { name: `Fund ${tag}`, type: 'MUTUAL_FUND', contributionAmount: 2000, investmentDate: `${MONTH}-01` },
  });
  expect(investment.status(), 'create investment').toBe(201);

  // Created records come back through the same APIs, and the dashboard still computes with them.
  expect(await (await page.request.get('/api/v1/transactions')).text()).toContain(`Shop ${tag}`);
  expect(await (await page.request.get('/api/v1/goals')).text()).toContain(`Goal ${tag}`);
  expect(await (await page.request.get('/api/v1/settings/accounts')).text()).toContain(`Acct ${tag}`);
  expect(await (await page.request.get('/api/v1/investments')).text()).toContain(`Fund ${tag}`);
  expect((await page.request.get('/api/v1/dashboard/overview')).status()).toBe(200);
}

test('USER can use every finance module', async ({ page }) => {
  await registerViaUi(page, uniqueEmail('mod-user'));
  await expect(page.getByRole('button', { name: 'Sign out' }).first()).toBeVisible();
  await exerciseFinanceModules(page, 'user');

  // Every main screen renders without an error state for a USER.
  for (const path of ['/', '/transactions', '/planning', '/insights', '/wealth']) {
    await page.goto(path);
    await expect(page.getByRole('button', { name: 'Sign out' }).first()).toBeVisible();
    await expect(page.getByText('Access denied (403)')).toHaveCount(0);
  }
});

test.describe('ADMIN', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'admin credentials not provided');

  test('ADMIN can use every finance module and the admin-only ones', async ({ page }) => {
    await loginViaUi(page, ADMIN_EMAIL!, ADMIN_PASSWORD!);
    await expect(page.getByRole('button', { name: 'Sign out' }).first()).toBeVisible();
    await exerciseFinanceModules(page, 'admin');

    for (const path of ['/api/v1/admin/users', '/api/v1/mailbox/status', '/api/v1/settings-center/overview', '/api/v1/settings/bank-passwords/status']) {
      expect((await page.request.get(path)).status(), path).toBe(200);
    }
    for (const path of ['/settings', '/assistant', '/transactions?tab=sources']) {
      await page.goto(path);
      await expect(page.getByText('Access denied (403)')).toHaveCount(0);
    }
  });
});
