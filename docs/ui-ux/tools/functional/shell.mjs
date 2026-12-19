/** QA_CHECKLIST sections 3-8 lines that are about the shell, dashboard and forms rather than an action. */
export default async function run(t) {
  const { session, go, call, ok, assert, dialog, check } = t;
  const admin = await session('admin@example.test', process.env.ADMIN_PW);
  let { page, api } = admin;
  t.setCurrent(page);
  const nav = () => page.locator('nav[aria-label="Primary"]');
  const size = (width, height = 850) => page.setViewportSize({ width, height });
  const moreButton = () => page.locator('.more-disclosure > button');

  await check('shell', 'One primary nav, visible and same labels at every width', async () => {
    const seen = {};
    for (const width of [320, 390, 768, 900, 1024, 1040, 1280, 1440]) {
      await size(width);
      await go(page, '/');
      assert((await nav().count()) === 1, `${await nav().count()} navs at ${width}`);
      const names = await nav().locator('a:visible').evaluateAll((a) => a.map((x) => x.textContent.replace(/\d+.*$/, '').trim()));
      assert(names.length >= 3, `nav hidden at ${width}`);
      seen[width] = names.join('|');
    }
    return JSON.stringify(seen);
  });
  await check('shell', 'aria-current, h1 and document.title on routes, tabs and aliases', async () => {
    await size(1440, 900);
    const out = [];
    for (const path of ['/', '/planning?tab=budgets', '/planning?tab=bills', '/planning?tab=goals', '/transactions', '/transactions?tab=review', '/wealth?tab=cards', '/wealth?tab=investments', '/wealth?tab=accounts', '/insights', '/assistant', '/settings', '/budget', '/goals', '/credit-cards', '/investments', '/subscriptions']) {
      await go(page, path);
      const current = await nav().locator('[aria-current]').evaluateAll((e) => e.map((x) => `${x.textContent.replace(/\d+.*$/, '').trim()}${x.getAttribute('aria-current') ? '' : '(no aria)'}`));
      out.push(`${path}=>${current.join('+') || 'NONE'} h1="${await page.locator('h1').first().innerText()}" title="${await page.title()}"`);
    }
    t.writeFileSync('nav-state.txt', out.join('\n'));
    const bad = out.filter((l) => /=>NONE/.test(l) && !/settings|assistant/.test(l));
    assert(!bad.length, bad.join('; '));
  });
  await check('shell', 'Review badge at every width with the count in the accessible name', async () => {
    await api('POST', '/api/v1/import/paste', { messages: 'Rs.450.00 debited from A/c XX1234 on 18-12-26 to QA BADGE SHOP. UPI Ref 912345678901' });
    const count = (await api('GET', '/api/v1/transactions/review')).length;
    assert(count > 0, 'nothing to review');
    for (const width of [390, 1440]) {
      await size(width);
      await go(page, '/');
      const name = await nav().locator('a[href="/transactions"]').evaluate((a) => a.getAttribute('aria-label') || a.textContent);
      assert(new RegExp(`\\b${count}\\b`).test(name), `name "${name}" at ${width}`);
    }
    return `count ${count}`;
  });
  await check('shell', 'More groups and profile content; disclosure semantics', async () => {
    await size(1440, 900);
    await go(page, '/');
    await moreButton().click();
    assert((await moreButton().getAttribute('aria-expanded')) === 'true', 'aria-expanded');
    const wide = await page.locator('.more-disclosure').innerText();
    assert(/Money/i.test(wide) && /Plan/i.test(wide) && /Analyse/i.test(wide), `groups: ${wide}`);
    assert((await page.locator('[role="menu"]').count()) === 0, 'role=menu used');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Account menu/ }).click();
    const body = await page.locator('body').innerText();
    for (const s of ['admin@example.test', 'Account settings', 'Household settings', 'Sign out', 'System']) assert(body.includes(s), `profile lacks ${s}`);
    await size(390);
    await go(page, '/');
    await moreButton().click();
    const phone = await dialog(page).innerText();
    for (const s of ['Credit Cards', 'Investments', 'Assistant', 'Dark']) assert(phone.includes(s), `More at 390 lacks ${s}`);
  });
  await check('shell', 'Dashboard at 390: safe-to-spend and first payment row above the fold; next payment once', async () => {
    await size(390, 844);
    await go(page, '/');
    const bar = (await page.locator('.primary-nav > ul').boundingBox()).y;
    const first = page.locator('ul.pay-rows > li').filter({ hasText: /Card statement|Bill ·/ }).first();
    const box = await first.boundingBox();
    const sts = await page.getByRole('heading', { name: /^Safe to spend/ }).boundingBox();
    await page.screenshot({ path: 'dashboard-fold-390.png' });
    assert(sts.y < bar && box.y + box.height <= bar, `row bottom ${box.y + box.height}, fold ${bar}`);
    assert((await page.getByText('Sample Rewards Card', { exact: true }).count()) === 1, 'payment repeated');
    return `row bottom ${Math.round(box.y + box.height)} of ${Math.round(bar)}`;
  });
  await check('shell', 'Dashboard below 1024: Needs attention follows Safe-to-spend in DOM order; compact period sheet below 768', async () => {
    await size(900);
    await go(page, '/');
    const h = await page.locator('main h2, main h3').allInnerTexts();
    const i = h.findIndex((x) => /^Safe to spend/.test(x));
    assert(/Needs attention/.test(h[i + 1]), `after safe-to-spend: ${h[i + 1]}`);
    await size(390);
    await go(page, '/');
    await page.getByRole('button', { name: /^Period: Month/ }).click();
    for (const p of ['Day', 'Week', 'Month', 'Quarter', 'Financial year', 'Custom']) await dialog(page).getByRole('button', { name: p, exact: true }).waitFor({ timeout: 2000 });
    await page.keyboard.press('Escape');
  });
  await check('shell', 'Spending KPI shows no percentage against a full previous period', async () => {
    await size(1440, 900);
    await go(page, '/');
    const text = await page.locator('main').getByText('Spending', { exact: true }).first().locator('xpath=ancestor::*[contains(., "₹")][1]').innerText();
    assert(/₹/.test(text), `not the KPI tile: ${text}`);
    assert(!text.includes('%'), text);
  });
  await check('shell', 'A 500 on budgets or credit cards affects only the widgets fed by it', async () => {
    const out = {};
    for (const [name, pattern] of [['budgets', '**/api/v1/budgets*'], ['credit-cards', '**/api/v1/credit-cards']]) {
      await page.route(pattern, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"message":"mock"}' }));
      await go(page, '/');
      await page.waitForTimeout(3000);
      out[name] = await page.getByRole('button', { name: /^Retry/ }).count();
      await page.getByRole('heading', { name: /^Safe to spend/ }).waitFor();
      await page.screenshot({ path: `widget-500-${name}.png` });
      await page.unroute(pattern);
    }
    // budgets feed "Needs attention" and "Budgets at risk"; without card data the card row falls back to a total.
    assert(out.budgets === 2 && out['credit-cards'] === 0, JSON.stringify(out));
    return JSON.stringify(out);
  });
  await check('shell', 'Quick Add offers five types, Expense first; default date is local at 01:30 IST', async () => {
    const ist = await session('admin@example.test', process.env.ADMIN_PW, { timezoneId: 'Asia/Kolkata' });
    await ist.page.clock.setFixedTime(new Date('2026-12-19T20:00:00Z'));
    await go(ist.page, '/');
    await ist.page.getByRole('button', { name: 'Add income / expense' }).click();
    const d = dialog(ist.page);
    for (const type of ['Expense', 'Income']) await d.getByText(type, { exact: true }).first().waitFor({ timeout: 2000 });
    assert(await d.getByRole('radio', { name: 'Expense' }).or(d.getByRole('button', { name: 'Expense' })).first().evaluate((e) => e.checked === true || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true'), 'Expense not the default');
    await d.getByRole('button', { name: /^(More|Other)/ }).first().click();
    for (const type of ['Transfer', 'Refund', 'Investment']) await ist.page.getByRole('button', { name: type, exact: true }).waitFor({ timeout: 2000 });
    await ist.page.keyboard.press('Escape');
    const date = await d.locator('input[type="date"], input[type="datetime-local"]').first().inputValue();
    await ist.context.close();
    assert(date.startsWith('2026-12-20'), `default date ${date}`);
    return date;
  });
  await check('shell', 'Invalid submit focuses the first invalid field: budgets, goals, accounts, investments, cards', async () => {
    await size(1440, 900);
    const bad = [];
    for (const [path, open] of [['/planning?tab=budgets', 'Add budget'], ['/planning?tab=goals', 'Create Savings Goal'], ['/wealth?tab=accounts', 'Add Account'], ['/wealth?tab=investments', 'Add investment'], ['/wealth?tab=cards', 'Add Credit Card']]) {
      await go(page, path);
      await page.getByRole('button', { name: open, exact: true }).click();
      await dialog(page).locator('button[type="submit"]').click();
      await page.waitForTimeout(300);
      const s = await dialog(page).evaluate((d) => ({ n: d.querySelectorAll('[aria-invalid="true"]').length, focus: document.activeElement?.getAttribute('aria-invalid') === 'true' }));
      if (!s.n || !s.focus) bad.push(`${path}: invalid=${s.n} focused=${s.focus}`);
      await page.keyboard.press('Escape');
    }
    assert(!bad.length, bad.join('; '));
  });
  await check('shell', 'Toasts: success polite, error assertive, auto-dismiss, clear of the bottom bar', async () => {
    await size(390, 844);
    await api('POST', '/api/v1/goals', { name: 'QA Toast Goal', targetAmount: 1000 });
    await go(page, '/planning?tab=goals');
    const input = page.getByLabel('Contribution for QA Toast Goal');
    await input.fill('10');
    await input.press('Enter');
    const toast = page.locator('.toast').first();
    await toast.waitFor();
    const live = await toast.evaluate((e) => { const r = e.closest('[aria-live],[role="status"],[role="alert"]'); return r?.getAttribute('aria-live') || r?.getAttribute('role'); });
    const [box, bar] = [await toast.boundingBox(), await page.locator('.primary-nav > ul').boundingBox()];
    assert(box.y + box.height <= bar.y + 1, `covered: toast bottom ${box.y + box.height}, bar ${bar.y}`);
    await toast.waitFor({ state: 'detached', timeout: 9000 });
    await page.route('**/api/v1/goals/*/contribute*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"message":"mock failure"}' }));
    await input.fill('10');
    await input.press('Enter');
    await toast.waitFor();
    const err = await toast.evaluate((e) => { const r = e.closest('[aria-live],[role="status"],[role="alert"]'); return r?.getAttribute('aria-live') || r?.getAttribute('role'); });
    await page.unroute('**/api/v1/goals/*/contribute*');
    assert(/polite|status/.test(live) && /assertive|alert/.test(err), `success=${live} error=${err}`);
    return `success=${live} error=${err}`;
  });
  await check('shell', 'Settings: Profile first; every section URL renders; mobile section list is a sheet', async () => {
    await size(1440, 900);
    await go(page, '/settings');
    await page.getByLabel('Display Name').waitFor();
    for (const s of ['profile', 'security', 'preferences', 'notifications', 'household', 'accounts', 'rules', 'automation', 'budgets', 'statement', 'integrations', 'ai', 'security-events', 'backup', 'diagnostics']) {
      await go(page, `/settings?section=${s}`);
      assert((await page.locator('.settings-layout, main').first().innerText()).length > 100, `empty ${s}`);
      assert((await page.getByRole('heading', { name: 'Access denied (403)' }).count()) === 0, `403 on ${s}`);
    }
    await size(390);
    await go(page, '/settings');
    await page.locator('main button[aria-haspopup="dialog"]').first().click();
    await dialog(page).getByText('Notifications').first().waitFor();
    await page.keyboard.press('Escape');
  });
  await check('shell', 'Insights: shared period selector and scope labels', async () => {
    await size(1440, 900);
    await go(page, '/insights');
    for (const p of ['Day', 'Week', 'Month', 'Quarter', 'Financial year', 'Custom']) await page.getByRole('button', { name: p, exact: true }).waitFor({ timeout: 2000 });
    await page.screenshot({ path: 'insights-1440.png', fullPage: true });
    assert(/so far|partial|in progress/i.test(await page.locator('main').innerText()), 'partial month not marked');
  });
  await admin.context.close();

  const user = await session('user@example.test', process.env.USER_PW);
  ({ page, api } = user);
  t.setCurrent(page);
  await check('shell', 'USER: settings lists only personal sections; no mailbox row; ledger empty-new state', async () => {
    await go(page, '/settings');
    const text = await page.locator('main').innerText();
    assert(!/Household & Members|Backup & Data|Bank & Email|ADMINISTRATION/i.test(text), 'admin section listed');
    await go(page, '/transactions');
    await page.getByText(/No transactions yet|Add your first|Nothing recorded/i).first().waitFor();
    await go(page, '/');
    assert(!/mailbox|gmail/i.test(await page.locator('main').innerText()), 'mailbox row shown');
  });
  await check('shell', 'Safe-to-spend without balances: CASHFLOW_ESTIMATE shows the server figure with an estimate note', async () => {
    await api('POST', '/api/v1/transactions', { amount: 50000, type: 'INCOME', merchant: 'QA Pay', txDate: '2026-12-01T10:00:00' });
    const sts = (await api('GET', '/api/v1/dashboard/overview?period=month')).safeToSpend;
    assert(sts.calculationMode === 'CASHFLOW_ESTIMATE' || sts.mode === 'CASHFLOW_ESTIMATE', `mode ${JSON.stringify(sts).slice(0, 200)}`);
    await go(page, '/');
    await page.getByText(/estimate/i).first().waitFor();
    await page.screenshot({ path: 'cashflow-estimate.png', fullPage: true });
  });
  await user.context.close();
}
