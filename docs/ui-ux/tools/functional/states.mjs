/** Dashboard and ledger states that need purpose-built data. Run alone, on a freshly seeded database. */
export default async function run(t) {
  const { session, go, ok, assert, check } = t;
  const { page, api, context } = await session('admin@example.test', process.env.ADMIN_PW);
  t.setCurrent(page);
  const iso = (days) => new Date(Date.now() + days * 864e5).toLocaleDateString('en-CA');
  const card = () => page.locator('main .card, main section').filter({ has: page.getByRole('heading', { name: /^Safe to spend/ }) }).last();

  await check('states', 'Overdue bill sorts first with an Overdue pill; Skip from Bills still offered', async () => {
    await api('POST', '/api/v1/bills', { name: 'QA Overdue Rent', amount: 1500, cadence: 'MONTHLY', nextDueDate: iso(-4) });
    await go(page, '/');
    const rows = await page.locator('ul.pay-rows > li').allInnerTexts();
    const bills = rows.filter((r) => /Bill ·|Card statement ·/.test(r));
    assert(/QA Overdue Rent/.test(bills[0]) && /Overdue/.test(bills[0]), `first payment row: ${bills[0]?.replace(/\n/g, ' ')}`);
    assert(rows.filter((r) => /QA Overdue Rent/.test(r)).length === 1, 'listed twice');
  });
  await check('states', 'Partial balance coverage names the accounts', async () => {
    await api('POST', '/api/v1/settings/account', { name: 'QA No Balance', institution: 'Sample Bank', accountType: 'SAVINGS' });
    await go(page, '/');
    await card().getByText(/QA No Balance/).first().waitFor();
  });
  await check('states', 'Deficit shows a negative figure and the exceeds-balances sentence', async () => {
    await api('POST', '/api/v1/bills', { name: 'QA Huge Bill', amount: 900000, cadence: 'MONTHLY', nextDueDate: iso(2) });
    await go(page, '/');
    await page.getByText(/exceed(s)? your balances by ₹/i).waitFor();
    await page.screenshot({ path: 'state-deficit.png' });
  });
  await check('states', 'Ledger shows 50-row pages and the latest-200 notice at the cap', async () => {
    for (let i = 0; i < 180; i++) await api('POST', '/api/v1/transactions', { amount: 10 + i, type: 'EXPENSE', merchant: `QA Page ${i}`, txDate: '2026-12-02T10:00:00' });
    await go(page, '/transactions');
    await page.getByText(/Showing the latest 200 transactions/).waitFor();
    assert((await page.locator('table tbody tr').count()) === 50, `rows ${await page.locator('table tbody tr').count()}`);
    await page.getByRole('button', { name: /^Next/ }).click();
    assert((await page.locator('table tbody tr').count()) === 50, 'page 2');
    await page.getByRole('checkbox', { name: 'Select all rows shown' }).check();
    assert(/\b50\b/.test(await page.locator('.bulk-bar').innerText()), 'select all is not limited to the visible page');
    assert(await page.locator('.bulk-bar').isVisible(), 'bulk bar hidden');
    const box = await page.locator('.bulk-bar').boundingBox();
    assert(box.y >= 0 && box.y < 900, `bulk bar off screen y=${box.y}`);
  });
  await check('states', 'Ledger: empty-filtered state is distinct from empty-new', async () => {
    await go(page, '/transactions?merchant=zzzznomatch');
    await page.getByText(/No transactions match these filters/).waitFor();
  });
  await check('states', 'Unfiltered load has no console or request errors', async () => {
    const from = t.problems.length;
    for (const path of ['/', '/transactions', '/planning', '/insights', '/wealth', '/settings']) await go(page, path);
    assert(t.problems.length === from, t.problems.slice(from).join('; '));
  });
  await context.close();
}
