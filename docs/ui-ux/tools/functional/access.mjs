const ADMIN_SECTIONS = ['household', 'accounts', 'rules', 'automation', 'budgets', 'statement', 'integrations', 'ai', 'security-events', 'backup', 'diagnostics'];
const ADMIN_APIS = [
  ['GET', '/api/v1/admin/users'], ['GET', '/api/v1/mailbox/status'], ['GET', '/api/v1/mailbox/documents'], ['GET', '/api/v1/mailbox/auth-url'],
  ['POST', '/api/v1/mailbox/connect'], ['POST', '/api/v1/mailbox/sync'], ['GET', '/api/v1/settings-center/overview'], ['GET', '/api/v1/settings-center/diagnostics'],
  ['GET', '/api/v1/settings-center/rules'], ['GET', '/api/v1/settings-center/backup/export'], ['GET', '/api/v1/settings-center/security-events'],
  ['GET', '/api/v1/settings/bank-passwords'], ['GET', '/api/v1/settings/export'], ['POST', '/api/v1/chat/widget'], ['POST', '/api/v1/import/paste'],
];

export default async function run(t) {
  const { session, go, call, ok, assert, dialog, confirm, check } = t;
  const user = await session('user@example.test', process.env.USER_PW);
  let { page, api } = user;
  t.setCurrent(page);

  await check('access', 'USER: new account sees the setup checklist and no ₹0.00 wall', async () => {
    await go(page, '/');
    await page.getByRole('heading', { name: /Set up your household/ }).waitFor();
    assert(!(await page.locator('main').innerText()).includes('₹0.00'), '₹0.00 shown');
  });
  await check('access', 'USER: no Assistant, Import, Household settings or chat launcher (1440 and 390)', async () => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 850 });
      await go(page, '/');
      assert((await page.getByRole('button', { name: 'Open assistant' }).count()) === 0, 'chat launcher');
      await page.locator('.more-disclosure > button').click();
      for (const name of ['Assistant', 'Import & sources']) assert((await page.getByRole('link', { name }).count()) === 0, `${name} in More at ${width}`);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /^Account menu/ }).click();
      await page.getByRole('link', { name: 'Account settings' }).waitFor();
      assert((await page.getByRole('link', { name: 'Household settings' }).count()) === 0, `Household settings at ${width}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  await check('access', 'USER: direct URLs to admin routes and sections are refused with the shell intact', async () => {
    const leaked = [];
    for (const path of ['/assistant', '/import', '/mailbox', ...ADMIN_SECTIONS.map((s) => `/settings?section=${s}`)]) {
      await go(page, path);
      const refused = await page.getByRole('heading', { name: 'Access denied (403)' }).isVisible();
      if (!refused || !(await page.locator('nav[aria-label="Primary"] a').first().isVisible())) leaked.push(path);
    }
    assert(!leaked.length, `not refused: ${leaked}`);
    await go(page, '/transactions?tab=sources');
    assert((await page.getByRole('tab', { name: 'Import & Sources' })).count && (await page.getByRole('tab', { name: 'Import & Sources' }).count()) === 0, 'tab offered');
    return `${3 + ADMIN_SECTIONS.length} URLs refused; sources tab falls back to the ledger`;
  });
  await check('access', 'USER: admin APIs return 403', async () => {
    const got = [];
    for (const [m, p] of ADMIN_APIS) got.push([p, await api(m, p, m === 'POST' ? {} : undefined, true)]);
    const bad = got.filter(([, s]) => s !== 403);
    assert(!bad.length, `not 403: ${JSON.stringify(bad)}`);
    return `${got.length} endpoints`;
  });

  await check('access', 'Keyboard only: add a transaction, filter, mark a bill paid, change theme, sign out', async () => {
    const tabTo = async (match, max = 80) => {
      for (let i = 0; i < max; i++) {
        await page.keyboard.press('Tab');
        const name = await page.evaluate(() => { const e = document.activeElement; return (e?.getAttribute('aria-label') || e?.labels?.[0]?.textContent || e?.textContent || '').trim(); });
        if (match.test(name)) return name;
      }
      throw new Error(`could not Tab to ${match}`);
    };
    await go(page, '/');
    await page.keyboard.press('Tab');
    assert(/skip/i.test(await page.evaluate(() => document.activeElement.textContent)), 'skip link is not the first tab stop');
    await tabTo(/^Add income/);
    await page.keyboard.press('Enter');
    await dialog(page).waitFor();
    await page.keyboard.type('12');
    await tabTo(/^Merchant/);
    await page.keyboard.type('QA Keyboard');
    await tabTo(/^Save Transaction/);
    ok(await call(page, 'POST', /\/api\/v1\/transactions$/, () => page.keyboard.press('Enter')), 'create');
    await go(page, '/transactions');
    await tabTo(/^Filter by merchant/);
    ok(await call(page, 'POST', /\/transactions\/search/, () => page.keyboard.type('QA Keyboard')), 'search');
    await api('POST', '/api/v1/bills', { name: 'QA KB Bill', amount: 100, cadence: 'MONTHLY', nextDueDate: new Date(Date.now() + 2 * 864e5).toLocaleDateString('en-CA') });
    await go(page, '/planning?tab=bills');
    await tabTo(/^Mark paid, QA KB Bill/);
    await page.keyboard.press('Enter');
    await dialog(page).waitFor();
    await tabTo(/^Mark as paid/);
    ok(await call(page, 'POST', /\/mark-paid/, () => page.keyboard.press('Enter')), 'mark paid');
    await go(page, '/');
    await tabTo(/^Account menu/);
    await page.keyboard.press('Enter');
    await tabTo(/^Dark$/);
    ok(await call(page, 'PATCH', /\/me\/preferences/, () => page.keyboard.press('Enter')), 'theme');
    assert((await page.locator('html').getAttribute('data-theme')) === 'dark', 'theme not applied');
    await api('PATCH', '/api/v1/me/preferences', { theme: 'light' });
    await go(page, '/');
    await tabTo(/^Account menu/);
    await page.keyboard.press('Enter');
    await tabTo(/^Sign out/);
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/login/);
    const look = await page.evaluate(() => [document.documentElement.getAttribute('data-theme'), Object.keys(localStorage)]);
    assert(look[0] === null && !look[1].some((k) => /look|theme/i.test(k)), `theme left after sign-out: ${JSON.stringify(look)}`);
  });

  await check('access', 'Expired session: login with a toast, then return to the original page', async () => {
    await page.getByLabel('Email').fill('user@example.test');
    await page.getByLabel('Password').fill(process.env.USER_PW);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('button', { name: /^Account menu/ }).waitFor();
    await go(page, '/');
    await user.context.clearCookies({ name: 'JSESSIONID' });
    await page.locator('nav[aria-label="Primary"] a[href="/transactions"]').click();
    await page.waitForURL(/\/login/);
    const url = page.url();
    await page.getByText(/session has expired/i).waitFor();
    await page.getByLabel('Email').fill('user@example.test');
    await page.getByLabel('Password').fill(process.env.USER_PW);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('button', { name: /^Account menu/ }).waitFor();
    assert(new URL(page.url()).pathname === '/transactions', `landed on ${page.url()} (login URL was ${url})`);
    return url;
  });
  await user.context.close();

  const admin = await session('admin@example.test', process.env.ADMIN_PW);
  ({ page, api } = admin);
  t.setCurrent(page);

  await check('access', 'Dialogs: focus in, trapped, background inert, Escape returns focus', async () => {
    for (const [width, name, trigger] of [
      [1440, 'Quick Add', () => page.getByRole('button', { name: 'Add income / expense' })],
      [390, 'More sheet', () => page.locator('.more-disclosure > button')],
      [390, 'Profile sheet', () => page.getByRole('button', { name: /^Account menu/ })],
    ]) {
      await page.setViewportSize({ width, height: 850 });
      await go(page, '/');
      await trigger().focus();
      await page.keyboard.press('Enter');
      await dialog(page).waitFor();
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press('Tab');
        assert(await dialog(page).evaluate((d) => d.contains(document.activeElement)), `${name}: focus escaped after ${i + 1} tabs`);
      }
      assert(await page.evaluate(() => { const m = document.querySelector('#main'); return Boolean(m.closest('[inert]')); }), `${name}: background not inert`);
      await page.keyboard.press('Escape');
      await dialog(page).waitFor({ state: 'detached' });
      assert(await trigger().evaluate((e) => e === document.activeElement), `${name}: focus not returned`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  await check('access', 'Route change focuses the h1 and aria-current follows', async () => {
    await go(page, '/');
    await page.locator('nav[aria-label="Primary"] a[href="/transactions"]').click();
    await page.waitForTimeout(600);
    const focused = await page.evaluate(() => document.activeElement.tagName);
    assert(focused === 'H1', `focus on ${focused}`);
    assert((await page.locator('nav[aria-label="Primary"] a[aria-current="page"]').getAttribute('href')) === '/transactions', 'aria-current');
  });
  await check('access', 'Legacy aliases land on the right tab', async () => {
    const want = { '/budget': 'Budget', '/subscriptions': 'Bills & subscriptions', '/goals': 'Goals', '/credit-cards': 'Credit Cards', '/investments': 'Investments', '/review': 'Review', '/import': 'Import & sources', '/mailbox': 'Import & sources', '/dashboard': 'Dashboard' };
    const bad = [];
    for (const [path, h1] of Object.entries(want)) {
      await go(page, path);
      const got = await page.locator('h1').first().innerText();
      if (got !== h1) bad.push(`${path} -> ${got}`);
    }
    assert(!bad.length, bad.join(', '));
  });
  await check('access', 'Dashboard: six periods, Custom validates the range, member filter is sent', async () => {
    await go(page, '/');
    for (const name of ['Day', 'Week', 'Quarter', 'Financial year', 'Month']) {
      await page.getByRole('button', { name, exact: true }).click();
      await page.waitForLoadState('networkidle');
    }
    await page.getByRole('button', { name: 'Custom', exact: true }).click();
    const dates = page.locator('main input[type="date"], [role="dialog"] input[type="date"]');
    await dates.first().fill('2026-12-10');
    await dates.nth(1).fill('2026-12-01');
    await page.waitForTimeout(300);
    const apply = page.getByRole('button', { name: /^Apply/ });
    if (await apply.count()) await apply.click().catch(() => {});
    await page.screenshot({ path: 'custom-range.png' });
    const invalid = (await page.locator('[aria-invalid="true"], .field-error, [role="alert"]').count()) > 0 || ((await apply.count()) && (await apply.isDisabled()));
    assert(invalid, 'reversed range accepted silently');
    await api('POST', '/api/v1/settings/person', { name: 'QA Partner', monthlyIncome: 0 });
    await go(page, '/');
    const select = page.locator('main select').first();
    const value = (await select.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent]))).find(([, n]) => n === 'QA Partner')?.[0];
    assert(value, 'member not offered');
    const r = await call(page, 'GET', /dashboard\/overview\?.*personId=/, () => select.selectOption(value));
    ok(r, 'member filter');
  });
  await check('access', '320 px and 400% zoom: Sign out reachable, no horizontal scroll', async () => {
    await page.setViewportSize({ width: 320, height: 256 });
    await go(page, '/');
    await page.getByRole('button', { name: /^Account menu/ }).click();
    const out = page.getByRole('button', { name: 'Sign out' });
    await out.scrollIntoViewIfNeeded();
    assert(await out.isVisible(), 'Sign out hidden');
    const box = await out.boundingBox();
    assert(box.y >= 0 && box.y + box.height <= 256 && box.x + box.width <= 320, `off screen ${JSON.stringify(box)}`);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  await check('access', 'Bottom bar never covers the focused control at 390 (ledger)', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await go(page, '/transactions');
    const hidden = [];
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press('Tab');
      const covered = await page.evaluate(() => {
        const e = document.activeElement; const bar = document.querySelector('.primary-nav > ul');
        // A focused tab panel taller than the viewport is not "covered"; only controls count.
        if (!e || !e.matches('button,a,input,select,textarea,summary') || !bar || e.closest('.primary-nav') || e === document.body || e.closest('.add-cta') || e.classList.contains('add-cta')) return null;
        const r = e.getBoundingClientRect(); const b = bar.getBoundingClientRect();
        return r.bottom > b.top + 2 && r.top < b.bottom ? (e.getAttribute('aria-label') || e.textContent).slice(0, 40) : null;
      });
      if (covered) hidden.push(covered);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    assert(!hidden.length, `covered: ${hidden.slice(0, 4)}`);
  });
  await check('access', 'Content stress: 60-character names and crore amounts at 320 px', async () => {
    const long = 'Sample Extraordinarily Long Merchant And Account Name 123456';
    const acct = await api('POST', '/api/v1/settings/account', { name: long, institution: long, accountType: 'SAVINGS', currentBalance: 123456789 });
    await api('POST', '/api/v1/transactions', { amount: 123456789, type: 'EXPENSE', merchant: long, accountId: acct.id, txDate: '2026-12-18T10:00:00' });
    await api('POST', '/api/v1/bills', { name: long, amount: 9999999, cadence: 'MONTHLY', nextDueDate: '2026-12-25' });
    await page.setViewportSize({ width: 320, height: 800 });
    const bad = [];
    for (const [name, path] of [['dashboard', '/'], ['ledger', '/transactions'], ['bills', '/planning?tab=bills'], ['accounts', '/wealth?tab=accounts'], ['budgets', '/planning?tab=budgets'], ['insights', '/insights']]) {
      await go(page, path);
      const r = await page.evaluate(() => {
        const wrapped = [...document.querySelectorAll('.num, .tabular, [class*="amount"], strong')].filter((e) => {
          if (!/^[\s+−=-]*₹[\d,.]+$/.test(e.textContent.trim()) || e.children.length) return false;
          const range = document.createRange(); range.selectNodeContents(e);
          return new Set([...range.getClientRects()].map((x) => Math.round(x.top))).size > 1;
        }).map((e) => e.textContent.trim());
        return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, wrapped };
      });
      await page.screenshot({ path: `stress-${name}-320.png`, fullPage: true });
      if (r.over > 0 || r.wrapped.length) bad.push(`${name}: overflow ${r.over}px, wrapped ${r.wrapped.slice(0, 2)}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await go(page, '/');
    await page.screenshot({ path: 'stress-dashboard-1440.png', fullPage: true });
    assert(!bad.length, bad.join('; '));
  });
  await check('access', 'Text spacing override and 200% zoom (640 px) cause no page overflow', async () => {
    await page.setViewportSize({ width: 640, height: 450 });
    const bad = [];
    for (const path of ['/', '/transactions', '/planning?tab=budgets', '/wealth?tab=cards', '/settings']) {
      await go(page, path);
      await page.addStyleTag({ content: '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}' });
      await page.waitForTimeout(200);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.screenshot({ path: `spacing-${path.replace(/\W+/g, '_')}.png` });
      if (over > 0) bad.push(`${path} ${over}px`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    assert(!bad.length, bad.join(', '));
  });
  await check('access', 'Forced colours: focus ring and current page stay visible', async () => {
    await page.emulateMedia({ forcedColors: 'active' });
    await go(page, '/transactions');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return `${s.outlineStyle} ${s.outlineWidth}`; });
    await page.screenshot({ path: 'forced-colors.png' });
    await page.emulateMedia({ forcedColors: 'none' });
    assert(!/^none/.test(ring) && !/ 0px$/.test(ring), `outline ${ring}`);
    return ring;
  });
  await admin.context.close();
}
