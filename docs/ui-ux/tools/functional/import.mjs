export default async function run(t) {
  const { session, go, call, ok, assert, dialog, confirm, row, menu, toast, check, FIX } = t;
  const { page, api, context } = await session('admin@example.test', process.env.ADMIN_PW);
  t.setCurrent(page);
  const list = () => api('GET', '/api/v1/transactions?limit=200');
  const sources = () => go(page, '/transactions?tab=sources');
  const statements = () => api('GET', '/api/v1/statements');

  await check('import', 'SMS paste and parse', async () => {
    await sources();
    await page.getByLabel('Messages to import').fill('Rs.321.00 debited from A/c XX0000 on 16-12-26 to VPA qapaste@upi. Ref 930000000001');
    const r = await call(page, 'POST', /\/import\/paste/, () => page.getByRole('button', { name: 'Import Pasted Messages' }).click());
    ok(r, 'paste');
    assert(r.body.total === 1, JSON.stringify(r.body));
    await page.getByRole('heading', { name: 'Latest Import Summary' }).waitFor();
    assert((await list()).some((x) => x.amount === 321), 'not persisted');
    return `confirmed=${r.body.confirmed} review=${r.body.review}`;
  });

  await check('import', 'Reprocess raw messages', async () => {
    await sources();
    const before = (await list()).length;
    const r = await call(page, 'POST', /\/import\/resync/, () => page.getByRole('button', { name: 'Reprocess Raw Messages' }).click());
    ok(r, 'resync');
    await toast(page, /Resync complete/);
    assert((await list()).length === before, `transaction count changed ${before} -> ${(await list()).length}`);
    return JSON.stringify(r.body).slice(0, 120);
  });

  const upload = async (file) => {
    await sources();
    await page.getByLabel('Upload statement files').setInputFiles(`${FIX}/${file}`);
    return call(page, 'POST', /\/statements\/upload/, () => page.getByRole('button', { name: /^Parse & Preview \(1 file\)/ }).click());
  };
  const preview = () => page.getByRole('dialog', { name: 'Review statement' });
  const detail = (id) => api('GET', `/api/v1/statements/${id}`);
  let csvId;

  await check('import', 'CSV upload opens a preview', async () => {
    const r = await upload('statement.csv');
    ok(r, 'upload');
    csvId = r.body.statement.id;
    await preview().waitFor();
    assert(r.body.rows.length === 4, `rows ${r.body.rows.length}`);
  });

  await check('import', 'Preview row edits: merchant, date, category, include toggle', async () => {
    const d = preview();
    const merchant = d.getByLabel('Merchant row 1').filter({ visible: true }).first();
    await merchant.fill('QA ROW EDITED');
    ok(await call(page, 'PATCH', /\/statements\/[^/]+\/rows\//, () => merchant.blur()), 'merchant');
    const date = d.getByLabel('Date row 1').filter({ visible: true }).first();
    await date.fill('2026-12-02');
    ok(await call(page, 'PATCH', /\/statements\/[^/]+\/rows\//, () => date.blur()), 'date');
    ok(await call(page, 'PATCH', /\/statements\/[^/]+\/rows\//, () => d.getByLabel('Category row 1').filter({ visible: true }).first().selectOption({ label: 'Shopping' })), 'category');
    ok(await call(page, 'PATCH', /\/statements\/[^/]+\/rows\//, () => d.getByLabel('Include row 2').filter({ visible: true }).first().click()), 'include');
    const rows = (await detail(csvId)).rows.sort((a, b) => a.rowIndex - b.rowIndex);
    assert(rows[0].merchant === 'QA ROW EDITED' && rows[0].txDate.startsWith('2026-12-02') && rows[0].categoryId && rows[1].included === false,
      JSON.stringify(rows.slice(0, 2).map((x) => [x.merchant, x.txDate, x.categoryId, x.included])));
  });

  await check('import', 'Override target account in preview', async () => {
    const select = preview().getByLabel('Target Account');
    const current = await select.inputValue();
    const values = await select.locator('option').evaluateAll((o) => o.map((x) => x.value));
    const next = values.find((v) => v && v !== current);
    assert(next, `no other account option: ${values}`);
    ok(await call(page, 'PATCH', /\/api\/v1\/statements\/[^/]+$/, () => select.selectOption(next)), 'meta');
    assert((await detail(csvId)).statement.targetAccountId === next, 'account not persisted');
  });

  await check('import', 'Close preview, resume it; after reload resume from the unfinished notice', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Resume preview' }).click();
    await preview().waitFor();
    await page.keyboard.press('Escape');
    await sources();
    await page.getByRole('button', { name: 'Resume statement.csv' }).click();
    await preview().waitFor();
    assert((await preview().getByLabel('Merchant row 1').filter({ visible: true }).first().inputValue()) === 'QA ROW EDITED', 'edit lost');
  });

  await check('import', 'Discard preview asks first, then deletes it', async () => {
    await preview().getByRole('button', { name: 'Discard Preview' }).click();
    await confirm(page, 'Cancel');
    assert((await statements()).some((s) => s.id === csvId), 'discarded on cancel');
    await preview().getByRole('button', { name: 'Discard Preview' }).click();
    ok(await call(page, 'DELETE', /\/statements\//, () => confirm(page, 'Discard')), 'delete');
    assert(!(await statements()).some((s) => s.id === csvId && s.status === 'PREVIEW_READY'), 'still staged');
  });

  const importPreview = async () => {
    const d = preview();
    const ack = d.getByRole('checkbox', { name: /Acknowledge balance/ });
    if (await ack.count()) await ack.check();
    const r = await call(page, 'POST', /\/statements\/[^/]+\/confirm/, () => d.getByRole('button', { name: /^Confirm & Import/ }).click());
    ok(r, 'confirm');
    return r;
  };

  await check('import', 'CSV confirm and import persists the edited preview', async () => {
    const up = await upload('statement.csv');
    ok(up, 'upload');
    await preview().waitFor();
    const m = preview().getByLabel('Merchant row 1').filter({ visible: true }).first();
    await m.fill('QA CSV IMPORTED');
    ok(await call(page, 'PATCH', /\/rows\//, () => m.blur()), 'merchant');
    ok(await call(page, 'PATCH', /\/rows\//, () => preview().getByLabel('Include row 2').filter({ visible: true }).first().click()), 'include');
    const r = await importPreview();
    const all = await list();
    assert(all.some((x) => x.merchant === 'QA CSV IMPORTED'), 'edited row missing');
    assert(!all.some((x) => /FLORIST/i.test(x.merchant ?? '')), 'excluded row imported');
    await page.getByRole('button', { name: 'View Transactions' }).waitFor();
    return `confirmed=${r.body.importedConfirmed} review=${r.body.importedReview}`;
  });

  await check('import', 'PDF upload, preview, import', async () => {
    const r = await upload('statement-plain.pdf');
    ok(r, 'upload');
    await preview().waitFor();
    assert(r.body.rows.length === 2, `rows ${r.body.rows.length} ${JSON.stringify(r.body.rows.map((x) => x.merchant))}`);
    await importPreview();
    assert((await list()).some((x) => /BOOKSHOP/i.test(x.merchant ?? '')), 'not persisted');
  });

  await check('import', 'Password-protected PDF: prompt, wrong password, right password, import', async () => {
    const r = await upload('statement-locked.pdf');
    assert(r.status === 422, `status ${r.status}`);
    const d = page.getByRole('dialog', { name: 'Unlock Encrypted PDF Statement' });
    const field = d.getByLabel('PDF statement password');
    assert(await field.evaluate((e) => e === document.activeElement), 'password field not focused');
    await field.fill('wrong-password');
    const bad = await call(page, 'POST', /\/statements\/upload/, () => d.getByRole('button', { name: 'Unlock & Preview' }).click());
    assert(bad.status === 422, `wrong password -> ${bad.status}`);
    assert((await field.inputValue()) === '', 'password not cleared after failure');
    await field.fill('fixture123');
    const good = await call(page, 'POST', /\/statements\/upload/, () => d.getByRole('button', { name: 'Unlock & Preview' }).click());
    ok(good, 'unlock');
    await preview().waitFor();
    await importPreview();
    assert((await list()).some((x) => /STATIONERY/i.test(x.merchant ?? '')), 'not persisted');
  });

  // ── Gmail: unconfigured OAuth, then the local demo mailbox ──
  const gmail = () => api('GET', '/api/v1/mailbox/status?provider=GMAIL');
  const actions = (item) => async () => {
    await page.getByRole('button', { name: /^More actions for / }).first().click();
    await page.getByRole('button', { name: item, exact: true }).click();
  };
  const demo = async () => {
    await page.getByRole('button', { name: 'Demo Mailbox (Local Testing)' }).click();
    ok(await call(page, 'POST', /\/mailbox\/connect/, () => page.getByRole('button', { name: 'Enable Demo Mailbox' }).click()), 'connect');
    assert((await gmail()).status === 'CONNECTED_DEMO', 'not connected');
  };

  await check('import', 'Gmail Connect with no OAuth client shows an error and stays on the page', async () => {
    await sources();
    const r = await call(page, 'GET', /\/mailbox\/auth-url/, () => page.getByRole('button', { name: 'Connect Gmail' }).click());
    await page.waitForTimeout(500);
    const url = new URL(page.url());
    assert(url.hostname === 'localhost', `navigated to ${url.hostname}`);
    assert(r.status >= 400, `status ${r.status} ${JSON.stringify(r.body).slice(0, 150)}`);
    return `HTTP ${r.status}; ${(await page.locator('[role=alert]').allInnerTexts()).join(' ').replace(/\s+/g, ' ').slice(0, 120)}`;
  });
  await check('import', 'Gmail demo connect', async () => { await sources(); await demo(); });
  await check('import', 'Gmail Sync Now (demo)', async () => {
    await sources();
    ok(await call(page, 'POST', /\/mailbox\/sync/, () => page.getByRole('button', { name: 'Sync Now' }).click()), 'sync');
    await toast(page, /Gmail sync \(/);
  });
  await check('import', 'Gmail pause and resume (demo)', async () => {
    await sources();
    ok(await call(page, 'POST', /\/mailbox\/pause/, actions('Pause automatic sync')), 'pause');
    assert((await gmail()).syncPaused === true, 'not paused');
    await page.getByText(/· Paused/).waitFor();
    assert(await page.getByRole('button', { name: 'Sync Now' }).isDisabled(), 'Sync Now enabled while paused');
    ok(await call(page, 'POST', /\/mailbox\/pause/, actions('Resume automatic sync')), 'resume');
    assert((await gmail()).syncPaused === false, 'still paused');
  });
  await check('import', 'Gmail full resync (demo)', async () => {
    await sources();
    const r = await call(page, 'POST', /\/mailbox\/sync/, actions('Full resync'));
    ok(r, 'full');
    assert(/true/.test(`${r.url} ${r.sent}`), `forceFull not sent: ${r.sent ?? r.url}`);
  });
  await check('import', 'Gmail Retry failed (demo connection)', async () => {
    await sources();
    const r = await call(page, 'POST', /\/mailbox\/retry-failed/, actions('Retry failed'));
    ok(r, 'retry');
  });
  await check('import', 'Gmail telemetry under Advanced (admin)', async () => {
    await sources();
    await page.getByText('Advanced: sync telemetry and indexed documents').click();
    await page.getByRole('heading', { name: 'Message Sync Telemetry' }).waitFor();
    await page.getByRole('heading', { name: /^Indexed Source Documents \([1-9]/ }).waitFor();
    await page.screenshot({ path: 'mailbox-advanced.png', fullPage: true });
  });
  await check('import', 'PDF password vault: save, list masked, rotate keys', async () => {
    await go(page, '/settings?section=integrations');
    await page.getByLabel(/^PDF (Statement )?Password/).fill('fixture-vault-1');
    ok(await call(page, 'POST', /\/settings\/bank-passwords$/, () => page.getByRole('button', { name: 'Save Encrypted Password' }).click()), 'save');
    const rules = await api('GET', '/api/v1/settings/bank-passwords');
    assert(rules.length === 1 && !JSON.stringify(rules).includes('fixture-vault-1'), 'rule missing or secret echoed');
    assert((await page.getByLabel(/^PDF (Statement )?Password/).inputValue()) === '', 'secret left in the form');
    ok(await call(page, 'POST', /\/bank-passwords.*rotate/, () => page.getByRole('button', { name: 'Rotate Keys' }).click()), 'rotate');
  });
  await check('import', 'PDF password vault: delete asks first', async () => {
    await go(page, '/settings?section=integrations');
    await row(page, 'HDFC').getByRole('button', { name: 'Delete' }).click();
    await confirm(page, 'Cancel');
    assert((await api('GET', '/api/v1/settings/bank-passwords')).length === 1, 'deleted on cancel');
    await row(page, 'HDFC').getByRole('button', { name: 'Delete' }).click();
    ok(await call(page, 'DELETE', /\/bank-passwords\//, () => confirm(page, 'Delete')), 'delete');
    assert((await api('GET', '/api/v1/settings/bank-passwords')).length === 0, 'still present');
  });
  await check('import', 'Settings integrations: Sync Now, pause, save Gmail policy (demo)', async () => {
    await go(page, '/settings?section=integrations');
    ok(await call(page, 'POST', /\/mailbox\/sync/, () => page.getByRole('button', { name: 'Sync Now' }).click()), 'sync');
    ok(await call(page, 'POST', /\/mailbox\/pause/, () => page.getByRole('button', { name: /^Pause/ }).click()), 'pause');
    ok(await call(page, 'POST', /\/mailbox\/pause/, () => page.getByRole('button', { name: /^Resume/ }).click()), 'resume');
    await page.getByLabel('Sync Cadence').selectOption({ index: 0 });
    ok(await call(page, 'PUT', /\/household-preferences/, () => page.getByRole('button', { name: 'Save Gmail Policy' }).click()), 'policy');
  });
  await check('import', 'Gmail disconnect keeps documents', async () => {
    await sources();
    const docs = (await api('GET', '/api/v1/mailbox/documents')).length;
    await actions('Disconnect')();
    ok(await call(page, 'POST', /\/mailbox\/disconnect/, () => confirm(page, 'Disconnect')), 'disconnect');
    assert((await gmail()).status === 'DISCONNECTED', 'still connected');
    assert((await api('GET', '/api/v1/mailbox/documents')).length === docs, 'documents removed');
    return `${docs} documents kept`;
  });
  await check('import', 'Gmail purge synced data removes documents', async () => {
    await sources();
    await demo();
    ok(await call(page, 'POST', /\/mailbox\/sync/, () => page.getByRole('button', { name: 'Sync Now' }).first().click()), 'sync');
    const before = (await api('GET', '/api/v1/mailbox/documents')).length;
    await actions('Purge synced data')();
    const r = await call(page, 'POST', /\/mailbox\/disconnect/, () => confirm(page, 'Disconnect & Purge'));
    ok(r, 'purge');
    const after = (await api('GET', '/api/v1/mailbox/documents')).length;
    assert((await gmail()).status === 'DISCONNECTED' && after < before, `status/docs ${before} -> ${after}`);
    return `${before} -> ${after} documents`;
  });
  await context.close();

  // ── iOS "Import from iOS Files" (web wiring only; the native picker needs a device) ──
  const ios = await session('admin@example.test', process.env.ADMIN_PW, {
    viewport: { width: 390, height: 844 }, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  });
  t.setCurrent(ios.page);
  await check('import', 'iOS Files picker: browser without the native plugin explains why', async () => {
    await go(ios.page, '/transactions?tab=sources');
    await ios.page.getByRole('button', { name: 'Import from iOS Files' }).click();
    await toast(ios.page, /only available on iOS native/);
  });
  await check('import', 'iOS Files picker: stubbed native plugin result is imported', async () => {
    await go(ios.page, '/transactions?tab=sources');
    await ios.page.evaluate(() => {
      window.Capacitor = { Plugins: { SMSImportPlugin: { presentDocumentPicker: async () => ({ fileName: 'sms.txt', contentType: 'txt', content: 'Rs.432.00 debited from A/c XX0000 on 16-12-26 to VPA qaios@upi. Ref 940000000001\n' }) } } };
    });
    ok(await call(ios.page, 'POST', /\/import\/paste/, () => ios.page.getByRole('button', { name: 'Import from iOS Files' }).click()), 'paste');
    assert((await ios.api('GET', '/api/v1/transactions?limit=200')).some((x) => x.amount === 432), 'not persisted');
  });
  await ios.context.close();
}
