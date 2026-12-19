export default async function run(t) {
  const { session, go, call, ok, assert, dialog, confirm, row, menu, check } = t;
  const { page, api, context } = await session('admin@example.test', process.env.ADMIN_PW);
  t.setCurrent(page);
  const bills = () => api('GET', '/api/v1/bills');
  const bill = async (name) => (await bills()).find((b) => b.name === name);
  const billsPage = () => go(page, '/planning?tab=bills');
  const iso = (days) => new Date(Date.now() + days * 864e5).toLocaleDateString('en-CA');
  const addBill = async (name, amount, due, pattern) => {
    await billsPage();
    await page.getByRole('button', { name: 'Add bill', exact: true }).click();
    const d = dialog(page);
    await d.getByLabel(/^Bill name/).fill(name);
    await d.getByLabel(/^Amount/).fill(amount);
    await d.getByLabel(/^Next due date/).fill(due);
    if (pattern) await d.getByLabel(/^Match payments containing/).fill(pattern);
    ok(await call(page, 'POST', /\/api\/v1\/bills$/, () => d.getByRole('button', { name: 'Add Bill' }).click()), 'create bill');
    assert(await bill(name), 'bill not persisted');
  };

  await check('planning', 'Bill: invalid submit shows inline errors and focuses the first', async () => {
    await billsPage();
    await page.getByRole('button', { name: 'Add bill', exact: true }).click();
    await dialog(page).getByRole('button', { name: 'Add Bill' }).click();
    const name = dialog(page).getByLabel(/^Bill name/);
    await dialog(page).getByText('Enter a bill name.').waitFor();
    assert((await name.getAttribute('aria-invalid')) === 'true' && (await name.evaluate((e) => e === document.activeElement)), 'aria-invalid/focus');
    await page.keyboard.press('Escape');
  });
  await check('planning', 'Bill: add', () => addBill('QA Water', '410', iso(3)));
  await check('planning', 'Bill: Mark paid without a match asks first, Cancel does nothing, confirm advances', async () => {
    await billsPage();
    const before = await bill('QA Water');
    await page.getByRole('button', { name: 'Mark paid, QA Water' }).click();
    await confirm(page, 'Cancel');
    assert((await bill('QA Water')).nextDueDate === before.nextDueDate, 'changed on cancel');
    await page.getByRole('button', { name: 'Mark paid, QA Water' }).click();
    const r = await call(page, 'POST', /\/mark-paid/, () => confirm(page, 'Mark as paid'));
    ok(r, 'mark paid');
    assert(!r.url.includes('transactionId'), 'sent a transaction id');
    const after = await bill('QA Water');
    assert(after.nextDueDate > before.nextDueDate, `${before.nextDueDate} -> ${after.nextDueDate} ${after.status}`);
  });
  await check('planning', 'Bill: Skip asks first, then advances the cycle', async () => {
    await billsPage();
    const before = await bill('QA Water');
    await page.getByRole('button', { name: 'Skip, QA Water' }).click();
    ok(await call(page, 'POST', /\/skip$/, () => confirm(page, 'Skip cycle')), 'skip');
    assert((await bill('QA Water')).nextDueDate > before.nextDueDate, 'not advanced');
  });
  await check('planning', 'Bill: Confirm Match links the chosen payment', async () => {
    await api('POST', '/api/v1/transactions', { amount: 777, type: 'EXPENSE', merchant: 'QA Gym', txDate: `${iso(-1)}T10:00:00` });
    await addBill('QA Gym', '777', iso(1), 'QA Gym');
    const candidates = (await bill('QA Gym')).candidatePayments;
    assert(candidates?.length, 'no candidate payment offered');
    await billsPage();
    await page.getByRole('combobox', { name: 'Matching payment for QA Gym' }).waitFor();
    await page.getByRole('button', { name: 'Confirm Match, QA Gym' }).click();
    const r = await call(page, 'POST', /\/mark-paid/, () => confirm(page, 'Confirm payment'));
    ok(r, 'confirm match');
    assert(r.url.includes(`transactionId=${candidates[0].id}`), r.url);
    const after = await bill('QA Gym');
    assert(!after.candidatePayments?.some((c) => c.id === candidates[0].id), 'candidate still offered');
  });
  await check('planning', 'Bill: Track as bill from a detected pattern', async () => {
    await billsPage();
    const patterns = await api('GET', '/api/v1/bills/recurring');
    const p = patterns.find((x) => !x.trackedAsBill);
    assert(p, 'no untracked pattern');
    ok(await call(page, 'POST', /\/api\/v1\/bills$/, () => page.getByRole('button', { name: `Track as bill, ${p.merchant}` }).click()), 'track');
    assert(await bill(p.merchant), 'bill not created');
    assert((await api('GET', '/api/v1/bills/recurring')).find((x) => x.merchant === p.merchant).trackedAsBill, 'pattern not flagged tracked');
    assert((await page.getByRole('button', { name: `Track as bill, ${p.merchant}` }).count()) === 0, 'button still offered');
    return p.merchant;
  });
  await check('planning', 'Bill: delete from row menu confirms', async () => {
    await billsPage();
    await menu(page, row(page, 'QA Water'), /^Actions for QA Water/, 'Delete');
    ok(await call(page, 'DELETE', /\/api\/v1\/bills\//, () => confirm(page, 'Delete bill')), 'delete');
    assert(!(await bill('QA Water')), 'still present');
  });
  await check('planning', 'Dashboard: Mark paid confirms before posting', async () => {
    await go(page, '/');
    const before = await bill('Sample Internet');
    await page.getByRole('button', { name: /^Mark Sample Internet, .*as paid/ }).click();
    ok(await call(page, 'POST', /\/mark-paid/, () => confirm(page, 'Mark as paid')), 'mark paid');
    assert((await bill('Sample Internet')).nextDueDate > before.nextDueDate, 'not advanced');
  });

  // ── Budgets ──
  const budgets = (m) => api('GET', `/api/v1/budgets?yearMonth=${m}`);
  await check('planning', 'Budget: add', async () => {
    await go(page, '/planning?tab=budgets');
    await page.getByRole('button', { name: 'Add budget' }).click();
    const d = dialog(page);
    await d.getByRole('button', { name: 'Save budget' }).click();
    assert((await d.locator('[aria-invalid="true"]').count()) > 0, 'no inline error');
    await d.getByLabel(/^Category/).selectOption({ label: 'Transport' });
    await d.getByLabel(/^Monthly limit/).fill('2500');
    ok(await call(page, 'POST', /\/api\/v1\/budgets$/, () => d.getByRole('button', { name: 'Save budget' }).click()), 'create');
    assert((await budgets('2026-12')).some((b) => b.categoryName === 'Transport' && b.budgetAmount === 2500), 'not persisted');
  });
  await check('planning', 'Budget: edit', async () => {
    await go(page, '/planning?tab=budgets');
    await menu(page, page, 'Actions for Transport budget', 'Edit');
    await dialog(page).getByLabel(/^Monthly limit/).fill('2600');
    ok(await call(page, 'POST', /\/api\/v1\/budgets$/, () => dialog(page).getByRole('button', { name: 'Save budget' }).click()), 'update');
    assert((await budgets('2026-12')).find((b) => b.categoryName === 'Transport').budgetAmount === 2600, 'not persisted');
  });
  await check('planning', 'Budget: delete confirms', async () => {
    await go(page, '/planning?tab=budgets');
    await menu(page, page, 'Actions for Transport budget', 'Delete');
    ok(await call(page, 'DELETE', /\/api\/v1\/budgets\//, () => confirm(page, 'Delete budget')), 'delete');
    assert(!(await budgets('2026-12')).some((b) => b.categoryName === 'Transport'), 'still present');
  });
  await check('planning', 'Budget: Copy previous month', async () => {
    await go(page, '/planning?tab=budgets&month=2027-01');
    assert((await budgets('2027-01')).length === 0, 'target month not empty');
    ok(await call(page, 'POST', /\/budgets\/copy-previous/, () => page.getByRole('button', { name: 'Copy previous month' }).click()), 'copy');
    const [from, to] = [await budgets('2026-12'), await budgets('2027-01')];
    assert(to.length === from.length && to.length > 0, `${from.length} -> ${to.length}`);
    return `${to.length} copied`;
  });

  // ── Goals ──
  const goal = async (name) => (await api('GET', '/api/v1/goals')).find((g) => g.name === name);
  await check('planning', 'Goal: create', async () => {
    await go(page, '/planning?tab=goals');
    await page.getByRole('button', { name: 'Create Savings Goal' }).click();
    const d = dialog(page);
    await d.getByLabel(/^Goal name/).fill('QA Trip');
    await d.getByLabel(/^Target amount/).fill('50000');
    ok(await call(page, 'POST', /\/api\/v1\/goals$/, () => d.locator('button[type="submit"]').click()), 'create');
    assert(await goal('QA Trip'), 'not persisted');
  });
  await check('planning', 'Goal: Contribute', async () => {
    await go(page, '/planning?tab=goals');
    const input = page.getByLabel('Contribution for QA Trip');
    await input.fill('1500');
    ok(await call(page, 'POST', /\/contribute/, () => input.press('Enter')), 'contribute');
    assert((await goal('QA Trip')).currentAmount === 1500, 'not persisted');
    assert((await input.inputValue()) === '', 'input not cleared');
  });
  await check('planning', 'Goal: edit', async () => {
    await go(page, '/planning?tab=goals');
    await menu(page, page, 'Actions for QA Trip', 'Edit');
    await dialog(page).getByLabel(/^Target amount/).fill('60000');
    ok(await call(page, 'PUT', /\/api\/v1\/goals\//, () => dialog(page).locator('button[type="submit"]').click()), 'update');
    assert((await goal('QA Trip')).targetAmount === 60000, 'not persisted');
  });
  await check('planning', 'Goal: delete confirms', async () => {
    await go(page, '/planning?tab=goals');
    await menu(page, page, 'Actions for QA Trip', 'Delete');
    ok(await call(page, 'DELETE', /\/api\/v1\/goals\//, () => confirm(page, 'Delete goal')), 'delete');
    assert(!(await goal('QA Trip')), 'still present');
  });
  await context.close();
}
