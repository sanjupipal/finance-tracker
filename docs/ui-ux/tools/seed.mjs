import { createRequire } from 'node:module';
const require = createRequire('/home/sanju/Desktop/FNC-app/frontend/package.json');
const { request } = require('@playwright/test');
const BASE = 'http://localhost:5199';
async function session(email, password, register) {
  const ctx = await request.newContext({ baseURL: BASE });
  const csrf = async () => {
    await ctx.get('/api/v1/health');
    const c = (await ctx.storageState()).cookies.find((x) => x.name === 'XSRF-TOKEN');
    return { 'X-XSRF-TOKEN': c.value };
  };
  const post = async (url, data) => {
    const res = await ctx.post(url, { data, headers: await csrf() });
    const body = await res.json().catch(() => ({}));
    if (!res.ok()) console.log('FAIL', url, res.status(), JSON.stringify(body).slice(0, 200));
    return body.data ?? body;
  };
  if (register) await post('/api/v1/auth/register', { name: 'Fixture User', email, password, confirmPassword: password });
  await post('/api/v1/auth/login', { email, password });
  return { ctx, post, get: async (u) => (await (await ctx.get(u)).json()).data };
}
await session('user@example.test', process.env.USER_PW, true);
const a = await session('admin@example.test', process.env.ADMIN_PW);
const cats = await a.get('/api/v1/settings/categories');
console.log('categories', cats.map((c) => c.id).join(','));
const cat = (re) => (cats.find((c) => re.test(c.id + ' ' + c.name)) ?? cats[0]).id;
const acct = await a.post('/api/v1/settings/account', { name: 'Sample Savings', institution: 'Sample Bank', accountType: 'SAVINGS', currentBalance: 245000 });
await a.post('/api/v1/settings/account', { name: 'Sample Wallet', institution: 'Sample Pay', accountType: 'WALLET', currentBalance: 3200 });
const spend = [[/groc/i,'Sample Grocer',4600],[/din|food/i,'Sample Cafe',1850],[/trans|travel/i,'Sample Metro',900],[/util|bill/i,'Sample Power Co',3100],[/shop/i,'Sample Store',7900]];
for (let m = 5; m >= 0; m--) {
  const day = (d) => { const t = new Date(Date.UTC(2026, 11 - m, d, 10)); return t.toISOString().slice(0, 19); };
  await a.post('/api/v1/transactions', { amount: 185000, type: 'INCOME', merchant: 'Sample Employer Salary', categoryId: cat(/salary|income/i), accountId: acct.id, txDate: day(1) });
  let d = 2;
  for (const [re, merchant, amt] of spend) await a.post('/api/v1/transactions', { amount: amt + m * 137, type: 'EXPENSE', merchant, categoryId: cat(re), accountId: acct.id, txDate: day(d += 3) });
}
for (const [re, amt] of [[/groc/i, 12000], [/din|food/i, 6000], [/shop/i, 6000]]) await a.post('/api/v1/budgets', { categoryId: cat(re), yearMonth: '2026-12', budgetAmount: amt });
await a.post('/api/v1/goals', { name: 'Emergency fund', targetAmount: 600000, monthlyContribution: 25000, targetDate: '2027-12-31' });
await a.post('/api/v1/investments', { name: 'Sample Index Fund', type: 'MUTUAL_FUND', contributionAmount: 50000, investmentDate: '2026-11-05' });
await a.post('/api/v1/credit-cards', { cardName: 'Sample Rewards Card', bankName: 'Sample Bank', holderName: 'Fixture Admin', cardNetwork: 'VISA', last4: '0000', expiryDate: '12/29', annualFee: 500, billingCycleDay: 5, dueDay: 22, creditLimit: 200000, statementBalance: 18400, minDue: 920, status: 'ACTIVE' });
await a.post('/api/v1/bills', { name: 'Sample Internet', amount: 999, cadence: 'MONTHLY', frequency: 'MONTHLY', nextDueDate: '2026-12-24', dueDate: '2026-12-24', categoryId: cat(/util|bill/i) });
await a.post('/api/v1/import/paste', { text: 'Rs.450.00 debited from A/c XX0000 on 16-12-26 to VPA sample@upi. Ref 000000000000', sender: 'VM-SAMPLE', source: 'SMS' });
console.log('seed done');
