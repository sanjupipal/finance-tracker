export default async function run(t) {
  const { session, go, call, ok, assert, dialog, confirm, row, menu, check } = t;
  const { page, api, context } = await session('admin@example.test', process.env.ADMIN_PW);
  t.setCurrent(page);
  const cards = () => api('GET', '/api/v1/credit-cards');
  const card = async (name) => (await cards()).find((c) => c.cardName === name);
  const accounts = () => api('GET', '/api/v1/settings/accounts');
  const account = async (name) => (await accounts()).find((a) => a.name === name);
  const cardsPage = () => go(page, '/wealth?tab=cards');

  await check('wealth', 'Card: add', async () => {
    await cardsPage();
    await page.getByRole('button', { name: 'Add Credit Card' }).click();
    const d = dialog(page);
    await d.getByLabel(/^Card name/).fill('QA Travel Card');
    await d.getByLabel(/^Bank name/).fill('Sample Bank');
    await d.getByLabel(/^Last 4/).fill('1111');
    await d.getByLabel(/^Statement balance/).fill('5000');
    await d.getByLabel(/^Due day/).fill('27');
    ok(await call(page, 'POST', /\/api\/v1\/credit-cards$/, () => d.locator('button[type="submit"]').click()), 'create');
    assert(await card('QA Travel Card'), 'not persisted');
  });
  await check('wealth', 'Card: edit', async () => {
    await cardsPage();
    await menu(page, row(page, 'QA Travel Card'), /^Actions for /, 'Edit');
    await dialog(page).getByLabel(/^Statement balance/).fill('5200');
    ok(await call(page, 'PUT', /\/api\/v1\/credit-cards\//, () => dialog(page).locator('button[type="submit"]').click()), 'update');
    assert((await card('QA Travel Card')).statementBalance === 5200, 'not persisted');
  });
  await check('wealth', 'Card: Pay records a transfer and reduces the statement balance', async () => {
    await cardsPage();
    await page.getByRole('button', { name: /^Pay, QA Travel Card/ }).click();
    const d = dialog(page);
    assert((await d.getByLabel(/^Payment amount/).inputValue()) === '5200', 'amount not prefilled');
    await d.getByLabel(/^Payment amount/).fill('1200');
    await d.getByLabel('Paid from account').selectOption({ label: 'Sample Savings' });
    ok(await call(page, 'POST', /\/record-payment/, () => d.getByRole('button', { name: 'Record payment' }).click()), 'pay');
    assert((await card('QA Travel Card')).statementBalance === 4000, `balance ${(await card('QA Travel Card')).statementBalance}`);
    const tx = (await api('GET', '/api/v1/transactions?limit=200')).find((x) => x.amount === 1200);
    assert(tx?.type === 'TRANSFER', `tx ${tx?.type}`);
  });
  await check('wealth', 'Card: "Which card to use?" lookup', async () => {
    await cardsPage();
    await page.getByLabel('Purchase amount').fill('2000');
    const r = await call(page, 'GET', /\/credit-cards\/recommend|recommend/, () => page.getByRole('button', { name: 'Find best card' }).click()).catch(async () => {
      return call(page, 'POST', /recommend/, () => page.getByRole('button', { name: 'Find best card' }).click());
    });
    ok(r, 'recommend');
    await page.getByText('Best choice').waitFor();
    return `${r.body.length} recommendations`;
  });
  await check('wealth', 'Card: delete confirms', async () => {
    await cardsPage();
    await menu(page, row(page, 'QA Travel Card'), /^Actions for /, 'Delete');
    ok(await call(page, 'DELETE', /\/api\/v1\/credit-cards\//, () => confirm(page, 'Delete card')), 'delete');
    assert(!(await card('QA Travel Card')), 'still present');
  });
  await check('wealth', 'Dashboard: card Pay opens the payment dialog and Cancel records nothing', async () => {
    await go(page, '/');
    const before = (await card('Sample Rewards Card')).statementBalance;
    await page.getByRole('button', { name: /^Pay Sample Rewards Card/ }).click();
    await dialog(page).getByRole('heading', { name: /Record payment to Sample Rewards Card/ }).waitFor();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    assert((await card('Sample Rewards Card')).statementBalance === before, 'balance changed');
  });

  const accountsPage = () => go(page, '/wealth?tab=accounts');
  await check('wealth', 'Account: add', async () => {
    await accountsPage();
    await page.getByRole('button', { name: 'Add Account' }).click();
    const d = dialog(page);
    await d.getByLabel(/^Account name/).fill('QA Current');
    await d.getByLabel(/^Institution/).fill('Sample Bank');
    await d.getByLabel(/^Current balance/).fill('1000');
    ok(await call(page, 'POST', /\/settings\/account$/, () => d.locator('button[type="submit"]').click()), 'create');
    assert(await account('QA Current'), 'not persisted');
  });
  await check('wealth', 'Account: Update balance (Accounts page)', async () => {
    await accountsPage();
    await page.getByRole('button', { name: 'Update balance, QA Current' }).click();
    await dialog(page).getByLabel(/^Current balance/).fill('2345.67');
    ok(await call(page, 'PATCH', /balance|account/, () => dialog(page).getByRole('button', { name: 'Save balance' }).click()).catch(async () => call(page, 'PUT', /balance|account/, () => dialog(page).getByRole('button', { name: 'Save balance' }).click())), 'balance');
    await accountsPage();
    await row(page, 'QA Current').getByText('₹2,345.67').waitFor();
  });
  await check('wealth', 'Account: edit', async () => {
    await accountsPage();
    await page.getByRole('button', { name: 'Edit, QA Current' }).click();
    await dialog(page).getByLabel(/^Institution/).fill('Sample Coop');
    ok(await call(page, 'PUT', /\/settings\/account\//, () => dialog(page).locator('button[type="submit"]').click()), 'update');
    assert((await account('QA Current')).institution === 'Sample Coop', 'not persisted');
  });
  await check('wealth', 'Account: archive asks first and is not styled destructive', async () => {
    await accountsPage();
    await page.getByRole('button', { name: 'Archive, QA Current' }).click();
    const button = dialog(page).getByRole('button', { name: 'Archive account' });
    assert(!(await button.getAttribute('class')).includes('danger'), 'styled as danger');
    ok(await call(page, 'DELETE', /\/settings\/account\//, () => button.click()), 'archive');
    await page.getByRole('button', { name: 'Archive, QA Current' }).waitFor({ state: 'detached' });
    assert(!(await account('QA Current'))?.active, 'still active');
  });
  await check('wealth', 'Quick balance from the dashboard dialog', async () => {
    await go(page, '/');
    await page.getByRole('button', { name: 'Update', exact: true }).click();
    const d = dialog(page);
    await d.waitFor();
    await page.screenshot({ path: 'dashboard-balance-dialog.png' });
    const input = d.locator('input[type="number"], input[inputmode="decimal"]').first();
    await input.fill('250000');
    const wait = page.waitForResponse((r) => r.request().method() !== 'GET' && /account|balance/.test(r.url()));
    await d.getByRole('button', { name: /save|update/i }).first().click();
    const res = await wait;
    assert(res.ok(), `HTTP ${res.status()}`);
    await page.waitForLoadState('networkidle');
    const nw = await api('GET', '/api/v1/net-worth');
    assert(nw.liquidAssets >= 250000, `liquid ${nw.liquidAssets}`);
    return `${res.request().method()} ${new URL(res.url()).pathname}`;
  });

  const investments = () => api('GET', '/api/v1/investments');
  const investment = async (name) => (await investments()).find((i) => i.name === name);
  const invPage = () => go(page, '/wealth?tab=investments');
  await check('wealth', 'Investment: add', async () => {
    await invPage();
    await page.getByRole('button', { name: 'Add investment' }).click();
    const d = dialog(page);
    await d.getByLabel(/^Instrument or fund name/).fill('QA Gold');
    await d.getByLabel(/^Amount contributed/).fill('7000');
    ok(await call(page, 'POST', /\/api\/v1\/investments$/, () => d.locator('button[type="submit"]').click()), 'create');
    assert(await investment('QA Gold'), 'not persisted');
  });
  await check('wealth', 'Investment: edit', async () => {
    await invPage();
    await menu(page, row(page, 'QA Gold'), /^Actions for /, 'Edit');
    await dialog(page).getByLabel(/^Amount contributed/).fill('7250');
    ok(await call(page, 'PUT', /\/api\/v1\/investments\//, () => dialog(page).locator('button[type="submit"]').click()), 'update');
    assert((await investment('QA Gold')).contributionAmount === 7250, 'not persisted');
    await page.getByText(/at cost/i).first().waitFor();
  });
  await check('wealth', 'Investment: delete confirms', async () => {
    await invPage();
    await menu(page, row(page, 'QA Gold'), /^Actions for /, 'Delete');
    ok(await call(page, 'DELETE', /\/api\/v1\/investments\//, () => confirm(page, 'Delete investment')), 'delete');
    assert(!(await investment('QA Gold')), 'still present');
  });
  await context.close();
}
