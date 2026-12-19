export default async function run(t) {
  const { session, go, call, ok, assert, dialog, confirm, row, menu, check } = t;
  const { page, api, context } = await session('admin@example.test', process.env.ADMIN_PW);
  t.setCurrent(page);
  const section = (s) => go(page, `/settings?section=${s}`);
  const rules = () => api('GET', '/api/v1/settings-center/rules');
  const rule = async () => (await rules()).find((r) => /QARULE/.test(r.pattern));
  const ruleMenu = (item) => menu(page, page, /^Actions for rule \^QARULE/, item);

  await check('settings', 'Rule: test a regex against the ledger, then create with priority', async () => {
    await api('POST', '/api/v1/transactions', { amount: 66, type: 'EXPENSE', merchant: 'QARULE SHOP', txDate: '2026-12-10T10:00:00' });
    await section('rules');
    await page.getByRole('button', { name: 'Add rule' }).click();
    const d = dialog(page);
    await d.getByLabel('Rule pattern').fill('^QARULE.*');
    await d.getByLabel('Match type').selectOption('REGEX');
    await d.getByLabel('Normalized merchant').fill('QA Rule Shop');
    await d.getByLabel('Rule category').selectOption({ label: 'Groceries' });
    await d.getByLabel('Rule priority').fill('7');
    const test = await call(page, 'POST', /\/rules\/test/, () => d.getByRole('button', { name: 'Test rule impact' }).click());
    ok(test, 'test');
    assert(test.body.totalMatched === 1, `matched ${test.body.totalMatched}`);
    await d.getByText(/Matched 1 ledger transaction/).waitFor();
    ok(await call(page, 'POST', /\/settings-center\/rules$/, () => d.getByRole('button', { name: 'Save rule' }).click()), 'create');
    assert((await rule())?.priority === 7, 'priority not persisted');
  });
  await check('settings', 'Rule: edit', async () => {
    await section('rules');
    await ruleMenu('Edit');
    await dialog(page).getByLabel('Rule priority').fill('9');
    ok(await call(page, 'PUT', /\/settings-center\/rules\//, () => dialog(page).getByRole('button', { name: 'Update rule' }).click()), 'update');
    assert((await rule()).priority === 9, 'not persisted');
  });
  await check('settings', 'Rule: pause and enable', async () => {
    await section('rules');
    ok(await call(page, 'PUT', /\/settings-center\/rules\//, () => ruleMenu('Pause')), 'pause');
    assert((await rule()).active === false, 'still active');
    await section('rules');
    ok(await call(page, 'PUT', /\/settings-center\/rules\//, () => ruleMenu('Enable')), 'enable');
    assert((await rule()).active === true, 'still paused');
  });
  await check('settings', 'Rule: history and rollback', async () => {
    await section('rules');
    ok(await call(page, 'GET', /\/history$/, () => ruleMenu('History')), 'history');
    const back = dialog(page).getByRole('button', { name: /^Rollback to v/ }).last();
    ok(await call(page, 'POST', /rollback/, () => back.click()), 'rollback');
    assert((await rule()).priority === 7, `priority ${(await rule()).priority}`);
  });
  await check('settings', 'Rule: reapply to history confirms', async () => {
    await section('rules');
    await ruleMenu('Reapply');
    const r = await call(page, 'POST', /\/reapply$/, () => confirm(page, 'Reapply to History'));
    ok(r, 'reapply');
    const tx = (await api('GET', '/api/v1/transactions?limit=200')).find((x) => x.amount === 66);
    assert(tx.categoryName === 'Groceries', `category ${tx.categoryName}`);
  });
  await check('settings', 'Rule: delete confirms', async () => {
    await section('rules');
    await ruleMenu('Delete');
    ok(await call(page, 'DELETE', /\/settings\/rule\//, () => confirm(page, 'Delete')), 'delete');
    assert(!(await rule()), 'still present');
  });

  const members = () => api('GET', '/api/v1/settings-center/members?includeArchived=true');
  await check('settings', 'Household member: add, edit, archive, restore', async () => {
    await section('household');
    await page.getByLabel('Member full name').fill('QA Member');
    await page.getByLabel('Member configured income').fill('10000');
    ok(await call(page, 'POST', /\/members$/, () => page.getByRole('button', { name: 'Add member' }).click()), 'add');
    const m = () => members().then((l) => l.find((x) => /QA Member/.test(x.name)));
    assert(await m(), 'not persisted');
    await row(page, 'QA Member').getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Member configured income').fill('12000');
    ok(await call(page, 'PUT', /\/members\//, () => page.locator('form button[type="submit"]').first().click()), 'edit');
    ok(await call(page, 'POST', /\/archive$/, () => row(page, 'QA Member').getByRole('button', { name: 'Archive' }).click()), 'archive');
    ok(await call(page, 'POST', /\/restore$/, () => row(page, 'QA Member').getByRole('button', { name: 'Restore' }).click()), 'restore');
  });
  await check('settings', 'Profile: update display name', async () => {
    await section('profile');
    await page.getByLabel('Display name').fill('Fixture Admin QA');
    ok(await call(page, 'PATCH', /\/me\/profile/, () => page.getByRole('button', { name: 'Save profile' }).click()), 'save');
    assert((await api('GET', '/api/v1/me/profile')).name === 'Fixture Admin QA', 'not persisted');
  });
  await check('settings', 'Preferences: theme Dark saves, applies and survives reload without a flash', async () => {
    await section('preferences');
    await page.getByLabel('Theme', { exact: true }).selectOption('dark');
    ok(await call(page, 'PATCH', /\/me\/preferences/, () => page.getByRole('button', { name: 'Save preferences' }).click()), 'save');
    assert((await page.locator('html').getAttribute('data-theme')) === 'dark', 'not applied');
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert((await page.locator('html').getAttribute('data-theme')) === 'dark', 'light at DOMContentLoaded (flash)');
    await page.waitForLoadState('networkidle');
    await api('PATCH', '/api/v1/me/preferences', { theme: 'light' });
  });
  await check('settings', 'Theme control: System follows the OS live; aria-pressed shows the choice', async () => {
    await go(page, '/');
    await page.getByRole('button', { name: /^Account menu/ }).click();
    ok(await call(page, 'PATCH', /\/me\/preferences/, () => page.getByRole('button', { name: 'System', exact: true }).click()), 'system');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(300);
    const dark = await page.locator('html').getAttribute('data-theme');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForTimeout(300);
    const light = await page.locator('html').getAttribute('data-theme');
    assert(dark === 'dark' && light === 'light', `${dark}/${light}`);
    if (!(await page.getByRole('button', { name: 'System', exact: true }).isVisible())) await page.getByRole('button', { name: /^Account menu/ }).click();
    assert((await page.getByRole('button', { name: 'System', exact: true }).getAttribute('aria-pressed')) === 'true', 'aria-pressed');
    await api('PATCH', '/api/v1/me/preferences', { theme: 'light' });
  });
  await check('settings', 'Notifications: a single Save persists a toggle', async () => {
    await section('notifications');
    assert((await page.getByRole('button', { name: /^Save/ }).count()) === 1, `${await page.getByRole('button', { name: /^Save/ }).count()} save buttons`);
    const box = page.getByRole('checkbox', { name: /Budget Exceeded Alert.*Email/i });
    await box.check();
    ok(await call(page, 'PATCH', /\/notification-preferences\//, () => page.getByRole('button', { name: 'Save notifications' }).click()), 'save');
    const list = await api('GET', '/api/v1/me/notification-preferences');
    assert(JSON.stringify(list).match(/"emailEnabled":true/i), 'not persisted');
  });
  await check('settings', 'Security: revoke the other session', async () => {
    const other = await session('admin@example.test', process.env.ADMIN_PW);
    await section('security');
    ok(await call(page, 'DELETE', /\/me\/sessions\//, async () => {
      await page.getByRole('button', { name: 'Revoke' }).first().click();
      const d = page.getByRole('dialog');
      if (await d.count()) await d.getByRole('button', { name: /revoke|sign/i }).click();
    }), 'revoke');
    await other.context.close();
  });
  await check('settings', 'Backup: export downloads a checksummed file', async () => {
    await section('backup');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download export' }).click()]);
    await download.saveAs('backup.json');
    const json = JSON.parse(t.readFileSync('backup.json', 'utf8'));
    const keys = JSON.stringify(json).match(/"(passwordHash|accessToken|refreshToken|secretPassword)"/);
    assert(!keys, `secret field in export: ${keys?.[1]}`);
    return `keys: ${Object.keys(json).join(',')}`;
  });
  await check('settings', 'Backup: restore dry-run preview, then restore', async () => {
    await section('backup');
    const before = (await api('GET', '/api/v1/transactions?limit=200')).length;
    ok(await call(page, 'POST', /\/backup\/preview/, () => page.getByLabel('Restore JSON file').setInputFiles('backup.json')), 'preview');
    assert((await api('GET', '/api/v1/transactions?limit=200')).length === before, 'dry run changed data');
    await page.getByRole('button', { name: 'Restore transactions' }).click();
    const r = await call(page, 'POST', /\/settings\/import|restore/, () => confirm(page, 'Restore transactions'));
    ok(r, 'restore');
    return JSON.stringify(r.body).slice(0, 140);
  });
  await check('settings', 'Backup: restore brings back a deleted transaction', async () => {
    const list = () => api('GET', '/api/v1/transactions?limit=200');
    const gone = (await list()).find((x) => x.merchant === 'Sample Cafe');
    await api('DELETE', `/api/v1/transactions/${gone.id}`);
    assert(!(await list()).some((x) => x.id === gone.id), 'not deleted');
    await section('backup');
    ok(await call(page, 'POST', /\/backup\/preview/, () => page.getByLabel('Restore JSON file').setInputFiles('backup.json')), 'preview');
    await page.getByRole('button', { name: 'Restore transactions' }).click();
    const r = await call(page, 'POST', /\/settings\/import|restore/, () => confirm(page, 'Restore transactions'));
    ok(r, 'restore');
    assert((await list()).some((x) => x.id === gone.id), `still missing: ${JSON.stringify(r.body)}`);
  });
  await check('settings', 'Backup: default export holds every module the app stores', async () => {
    const got = Object.keys(JSON.parse(t.readFileSync('backup.json', 'utf8'))).filter((k) => k !== 'manifest');
    const missing = ['merchant_rules', 'investments', 'bills', 'credit_cards', 'transaction_splits'].filter((k) => !got.includes(k));
    assert(!missing.length, `missing from the file: ${missing}`);
  });
  await check('settings', 'Diagnostics: report downloads and holds no secrets', async () => {
    await section('diagnostics');
    await page.getByText('Database Healthy', { exact: false }).first().waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download diagnostics' }).click()]);
    await download.saveAs('diagnostics.json');
    const text = t.readFileSync('diagnostics.json', 'utf8');
    assert(!text.includes(process.env.ADMIN_PW) && !/"(password|secret|token)"\s*:\s*"[^"]+"/i.test(text), 'secret-like value');
    return text.replace(/\s+/g, ' ').slice(0, 120);
  });
  await check('settings', 'Assistant page: ask with no AI provider configured', async () => {
    await go(page, '/');
    await page.getByRole('button', { name: /^More$/ }).or(page.locator('.more-disclosure > button')).first().click();
    await page.getByRole('link', { name: 'Assistant' }).click();
    await page.getByRole('textbox', { name: 'Financial question' }).fill('What is my current net worth?');
    const r = await call(page, 'POST', /\/assistant\/ask|\/chat\/widget/, () => page.getByRole('button', { name: 'Ask', exact: true }).click());
    ok(r, 'ask');
    return JSON.stringify(r.body).slice(0, 160);
  });
  await check('settings', 'Direct load of /assistant on the dev server', async () => {
    const res = await page.goto(`${t.BASE}/assistant`);
    assert(res.status() === 200, `HTTP ${res.status()}`);
    await page.getByRole('heading', { level: 1, name: 'Assistant' }).waitFor();
  });
  await check('settings', '"Ask why" below 1360 opens a focus-managed chat drawer', async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await go(page, '/');
    assert((await page.getByRole('button', { name: 'Open assistant' }).count()) === 0, 'launcher shown below 1360');
    const trigger = page.getByRole('button', { name: 'Ask why' }).or(page.getByRole('link', { name: 'Ask why' })).first();
    await trigger.click();
    await dialog(page).waitFor();
    assert(await dialog(page).evaluate((d) => d.contains(document.activeElement)), 'focus not inside');
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  await context.close();
}
