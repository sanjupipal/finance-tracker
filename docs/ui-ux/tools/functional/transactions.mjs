export default async function run(t) {
  const { session, go, call, ok, assert, dialog, confirm, row, menu, check } = t;
  const { page, api, context } = await session('admin@example.test', process.env.ADMIN_PW);
  t.setCurrent(page);
  const list = () => api('GET', '/api/v1/transactions?limit=200');
  const byMerchant = async (m) => (await list()).find((x) => x.merchant === m);
  const today = new Date().toLocaleDateString('en-CA');

  await check('transactions', 'Quick Add: invalid submit shows inline error, aria-invalid and focus', async () => {
    await go(page, '/transactions');
    await page.getByRole('button', { name: 'Add income / expense' }).click();
    await dialog(page).getByRole('button', { name: 'Save Transaction' }).click();
    const amount = dialog(page).getByLabel(/^Amount/);
    await dialog(page).getByText('Amount is required').waitFor();
    assert((await amount.getAttribute('aria-invalid')) === 'true', 'aria-invalid missing');
    assert(await amount.evaluate((e) => e === document.activeElement), 'focus not on amount');
    assert((await dialog(page).getByLabel('Date', { exact: true }).inputValue()) === today, 'default date is not the local date');
    await page.keyboard.press('Escape');
  });

  for (const [label, merchant, amount, type] of [['Expense', 'QA Quick Expense', '123.45', 'EXPENSE'], ['Income', 'QA Quick Income', '500', 'INCOME'], ['Transfer', 'QA Quick Transfer', '50', 'TRANSFER'], ['Refund', 'QA Quick Refund', '25', 'REFUND'], ['Investment', 'QA Quick Invest', '75', 'INVESTMENT']]) {
    await check('transactions', `Quick Add: ${label}`, async () => {
      await go(page, '/transactions');
      await page.getByRole('button', { name: 'Add income / expense' }).click();
      const d = dialog(page);
      if (['Expense', 'Income'].includes(label)) await d.getByRole('button', { name: label, exact: true }).click();
      else {
        await d.getByRole('button', { name: /^Other type/ }).click();
        await page.getByRole('button', { name: label, exact: true }).click();
      }
      await dialog(page).getByLabel(/^Amount/).fill(amount);
      await dialog(page).getByLabel('Merchant / Description').fill(merchant);
      ok(await call(page, 'POST', /\/api\/v1\/transactions$/, () => dialog(page).getByRole('button', { name: 'Save Transaction' }).click()), 'create');
      const saved = await byMerchant(merchant);
      assert(saved && saved.type === type && saved.amount === Number(amount), `persisted ${JSON.stringify(saved && { type: saved.type, amount: saved.amount })}`);
      assert(saved.txDate.startsWith(today), `date ${saved.txDate}`);
    });
  }

  await check('transactions', 'Edit transaction (drawer) persists merchant and amount', async () => {
    await go(page, '/transactions');
    await menu(page, row(page, 'QA Quick Expense'), /^Actions for QA Quick Expense/, 'Edit');
    await dialog(page).getByLabel('Merchant', { exact: true }).fill('QA Edited Expense');
    await dialog(page).getByLabel(/^Amount/).fill('150');
    ok(await call(page, 'PATCH', /\/api\/v1\/transactions\//, () => dialog(page).getByRole('button', { name: 'Save Changes' }).click()), 'patch');
    const saved = await byMerchant('QA Edited Expense');
    assert(saved?.amount === 150, `persisted ${saved?.amount}`);
  });

  await check('transactions', 'Edit transaction with "Always categorize" saves a merchant rule', async () => {
    await go(page, '/transactions');
    await menu(page, row(page, 'QA Edited Expense'), /^Actions for QA Edited Expense/, 'Edit');
    await dialog(page).getByLabel('Category', { exact: true }).selectOption({ label: 'Dining' });
    await dialog(page).getByRole('checkbox', { name: /Always categorize/ }).check();
    ok(await call(page, 'PATCH', /\/api\/v1\/transactions\//, () => dialog(page).getByRole('button', { name: 'Save Changes' }).click()), 'patch');
    const rules = await api('GET', '/api/v1/settings-center/rules');
    assert(rules.some((r) => /QA Edited Expense/i.test(r.pattern)), `no rule; ${rules.map((r) => r.pattern)}`);
    assert((await byMerchant('QA Edited Expense')).categoryName === 'Dining', 'category not persisted');
  });

  const openSplits = async () => {
    await go(page, '/transactions');
    await menu(page, row(page, 'Sample Store'), /^Actions for Sample Store/, 'Edit');
    await dialog(page).getByRole('tab', { name: /split/i }).click();
    return dialog(page);
  };
  const store = async () => (await list()).find((x) => x.merchant === 'Sample Store' && x.amount === 7900);

  await check('transactions', 'Splits: a row without a category is not saved', async () => {
    const d = await openSplits();
    await d.getByRole('button', { name: '+ Add Split' }).click();
    const enabled = await d.getByRole('button', { name: 'Save Splits' }).isEnabled();
    if (!enabled) return 'Save disabled with an empty row';
    const r = await call(page, 'PUT', /\/splits$/, () => d.getByRole('button', { name: 'Save Splits' }).click());
    const saved = await store();
    await page.waitForTimeout(300);
    const message = (await page.locator('[role=alert], [role=status]').allInnerTexts()).join(' / ').replace(/\s+/g, ' ').slice(0, 160);
    if (r.status >= 400) return `server refused with ${r.status}; UI said: ${message}`;
    assert(r.status >= 400, `empty-category, zero-amount split accepted: HTTP ${r.status}, saved ${JSON.stringify(saved.splits?.map((x) => [x.categoryId, x.amount]))}`);
  });

  await check('transactions', 'Splits: add a second row, blocked until balanced, save', async () => {
    const d = await openSplits();
    while ((await d.getByRole('button', { name: /^Remove split/ }).count()) > 0) await d.getByRole('button', { name: /^Remove split/ }).first().click();
    await d.getByRole('button', { name: '+ Add Split' }).click();
    await d.getByRole('button', { name: '+ Add Split' }).click();
    await d.getByLabel('Category for split 1').selectOption({ label: 'Shopping' });
    await d.getByLabel('Amount for split 1').fill('5000');
    await d.getByLabel('Category for split 2').selectOption({ label: 'Groceries' });
    assert(await d.getByRole('button', { name: 'Save Splits' }).isDisabled(), 'save enabled while unbalanced');
    await d.getByLabel('Amount for split 2').fill('2900');
    const r = await call(page, 'PUT', /\/splits$/, () => d.getByRole('button', { name: 'Save Splits' }).click());
    ok(r, 'splits');
    const saved = await store();
    assert(saved.split === true && saved.splits?.length === 2, `split=${saved.split} n=${saved.splits?.length}`);
    return new URL(r.url).pathname;
  });

  await check('transactions', 'Splits: edit amounts and remove a row', async () => {
    const d = await openSplits();
    await d.getByRole('button', { name: 'Remove split 2' }).click();
    await d.getByLabel('Amount for split 1').fill('7900');
    ok(await call(page, 'PUT', /\/splits$/, () => d.getByRole('button', { name: 'Save Splits' }).click()), 'splits');
    const saved = await store();
    assert(saved.splits?.length === 1, `n=${saved.splits?.length}`);
  });

  await check('transactions', 'Delete from row menu asks first; Cancel keeps, confirm removes', async () => {
    await go(page, '/transactions');
    await menu(page, row(page, 'QA Quick Refund'), /^Actions for QA Quick Refund/, 'Delete');
    assert((await dialog(page).locator('h2').innerText()).includes('QA Quick Refund'), 'dialog does not name the object');
    await confirm(page, 'Cancel');
    assert(await byMerchant('QA Quick Refund'), 'deleted on cancel');
    await menu(page, row(page, 'QA Quick Refund'), /^Actions for QA Quick Refund/, 'Delete');
    ok(await call(page, 'DELETE', /\/api\/v1\/transactions\//, () => confirm(page, 'Delete')), 'delete');
    assert(!(await byMerchant('QA Quick Refund')), 'still present');
  });

  const pick = async (names) => {
    for (const n of names) await page.getByRole('checkbox', { name: new RegExp(`^Select ${n}`) }).first().check();
  };

  await check('transactions', 'Filter by merchant; selection is cleared when the filter changes', async () => {
    await go(page, '/transactions');
    await pick(['Sample Cafe']);
    const r = await call(page, 'POST', /\/transactions\/search/, () => page.getByRole('searchbox', { name: 'Filter by merchant or notes' }).fill('Metro'));
    ok(r, 'search');
    await page.waitForTimeout(400);
    assert((await page.getByRole('checkbox', { name: /^Select Sample Cafe/ }).count()) === 0, 'filtered row still visible');
    assert((await page.getByRole('button', { name: 'Set Type' }).count()) === 0, 'bulk bar survived the filter change');
    await page.getByRole('checkbox', { name: 'Select all rows shown' }).check();
    const n = await page.getByRole('checkbox', { name: /^Select Sample Metro/ }).count();
    assert((await page.locator('.bulk-bar').innerText()).includes(String(n)), `bulk bar count != visible ${n}`);
  });

  await check('transactions', 'Date filter via Filters drawer returns matching rows with chips', async () => {
    await go(page, '/transactions');
    await page.getByRole('button', { name: /^Filters/ }).click();
    await call(page, 'POST', /\/transactions\/search/, () => dialog(page).getByLabel('From date').fill('2026-12-01'));
    const r = await call(page, 'POST', /\/transactions\/search/, () => dialog(page).getByLabel('To date').fill('2026-12-09'));
    ok(r, 'search');
    await dialog(page).getByRole('button', { name: 'Done' }).click();
    assert(r.body.length > 0 && r.body.every((x) => x.txDate >= '2026-12-01' && x.txDate < '2026-12-10'), `rows ${r.body.map((x) => x.txDate)}`);
    await page.getByRole('button', { name: /^Remove filter From/ }).waitFor();
    await page.getByRole('button', { name: /^Remove filter To/ }).click();
  });

  await check('transactions', 'Sort by amount sets aria-sort', async () => {
    await go(page, '/transactions');
    await page.getByRole('button', { name: /^Amount/ }).click();
    assert((await page.locator('th[aria-sort="descending"]').innerText()).match(/amount/i), 'no aria-sort on amount');
  });

  await check('transactions', 'Bulk categorize selected rows', async () => {
    await go(page, '/transactions');
    await pick(['Sample Cafe', 'Sample Metro']);
    await page.getByRole('combobox', { name: 'Bulk category' }).selectOption({ label: 'Shopping' });
    const r = await call(page, 'POST', /\/transactions\/bulk/, () => page.getByRole('button', { name: 'Categorize' }).click());
    ok(r, 'bulk');
    const ids = JSON.parse(r.sent).transactionIds;
    const after = await list();
    assert(ids.length === 2 && ids.every((id) => after.find((x) => x.id === id).categoryName === 'Shopping'), 'category not persisted');
  });

  await check('transactions', 'Bulk set type on selected rows', async () => {
    await go(page, '/transactions');
    await pick(['QA Quick Invest']);
    await page.getByRole('combobox', { name: 'Bulk type' }).selectOption('TRANSFER');
    const r = await call(page, 'POST', /\/transactions\/bulk/, () => page.getByRole('button', { name: 'Set Type' }).click());
    ok(r, 'bulk');
    assert((await byMerchant('QA Quick Invest')).type === 'TRANSFER', 'type not persisted');
  });

  await check('transactions', 'Bulk delete confirms with a count, then removes', async () => {
    await go(page, '/transactions');
    await pick(['QA Quick Invest', 'QA Quick Transfer']);
    await page.locator('.bulk-bar').getByRole('button', { name: 'Delete', exact: true }).click();
    assert((await dialog(page).locator('h2').innerText()).includes('2'), 'no count');
    ok(await call(page, 'POST', /\/transactions\/bulk/, () => confirm(page, 'Delete Selected')), 'bulk delete');
    assert(!(await byMerchant('QA Quick Invest')) && !(await byMerchant('QA Quick Transfer')), 'still present');
  });

  // ── Review queue: unknown-category SMS alerts land in NEEDS_REVIEW ──
  const sms = (amount, ref, vpa) => ({ messages: `Rs.${amount} debited from A/c XX0000 on 16-12-26 to VPA ${vpa}@upi. Ref ${ref}` });
  for (const [i, v] of ['qaapprove', 'qareject', 'qatransfer', 'qafix', 'qabulk'].entries()) await api('POST', '/api/v1/import/paste', sms(`${601 + i}.00`, `90000000000${i}`, v));
  const review = () => api('GET', '/api/v1/transactions/review');
  const reviewRow = async (amount) => {
    await go(page, '/transactions?tab=review');
    return page.locator('tr').filter({ hasText: `${amount}.00` }).first();
  };
  const statusOf = async (id) => (await list()).find((x) => x.id === id);
  const idFor = async (amount) => (await review()).find((x) => x.amount === amount)?.id;

  await check('transactions', 'Review: queue count matches the badge', async () => {
    await go(page, '/transactions?tab=review');
    const queue = await review();
    const inbox = await api('GET', '/api/v1/inbox/summary');
    await page.getByRole('button', { name: `Needs Review (${queue.length})` }).waitFor();
    assert(queue.length >= 5, `only ${queue.length} in review`);
    const badge = await page.locator('nav[aria-label="Primary"] a[href="/transactions"]').innerText();
    assert(badge.includes(String(inbox.needsReviewCount + inbox.pendingDuplicatesCount)), `badge "${badge}"`);
    return `${queue.length} queued`;
  });

  await check('transactions', 'Review: Approve', async () => {
    const id = await idFor(601);
    const r = await reviewRow(601);
    ok(await call(page, 'POST', /\/approve$/, () => r.getByRole('button', { name: 'Approve' }).click()), 'approve');
    assert((await statusOf(id)).status === 'CONFIRMED', 'not confirmed');
  });

  await check('transactions', 'Review: Reject asks first, then rejects', async () => {
    const id = await idFor(602);
    const r = await reviewRow(602);
    await r.getByRole('button', { name: 'Reject' }).click();
    ok(await call(page, 'POST', /\/reject$/, () => confirm(page, 'Reject transaction')), 'reject');
    assert((await statusOf(id))?.status === 'REJECTED', 'not rejected');
  });

  await check('transactions', 'Review: Transfer', async () => {
    const id = await idFor(603);
    const r = await reviewRow(603);
    ok(await call(page, 'PATCH', /\/api\/v1\/transactions\//, () => r.getByRole('button', { name: 'Transfer' }).click()), 'transfer');
    const s = await statusOf(id);
    assert(s.type === 'TRANSFER' && s.status === 'CONFIRMED', `${s.type}/${s.status}`);
  });

  await check('transactions', 'Review: Fix category with Rule saves both', async () => {
    const id = await idFor(604);
    const r = await reviewRow(604);
    await r.getByRole('combobox', { name: /^Category for/ }).selectOption({ label: 'Groceries' });
    await r.getByRole('checkbox', { name: 'Rule' }).check();
    ok(await call(page, 'PATCH', /\/api\/v1\/transactions\//, () => r.getByRole('button', { name: 'Fix' }).click()), 'fix');
    const s = await statusOf(id);
    assert(s.status === 'CONFIRMED' && s.categoryName === 'Groceries', `${s.status}/${s.categoryName}`);
    const rules = await api('GET', '/api/v1/settings-center/rules');
    assert(rules.some((x) => new RegExp(s.merchant, 'i').test(x.pattern)), `no rule for ${s.merchant}`);
  });

  await check('transactions', 'Bulk confirm a NEEDS_REVIEW row from the ledger', async () => {
    const tx = (await review()).find((x) => x.amount === 605);
    await go(page, `/transactions?status=NEEDS_REVIEW`);
    await page.getByRole('checkbox', { name: new RegExp(`^Select ${tx.merchant}, .*605`) }).check();
    ok(await call(page, 'POST', /\/transactions\/bulk/, () => page.locator('.bulk-bar').getByRole('button', { name: 'Confirm', exact: true }).click()), 'bulk confirm');
    assert((await statusOf(tx.id)).status === 'CONFIRMED', 'not confirmed');
  });

  await check('transactions', 'Source evidence: Inspect shows the raw message', async () => {
    const tx = (await list()).find((x) => x.amount === 601);
    await go(page, '/transactions');
    const r = await call(page, 'GET', /\/source$/, () => menu(page, row(page, '601.00'), /^Actions for /, 'Inspect'));
    ok(r, 'source');
    await dialog(page).getByText(/qaapprove@upi/i).first().waitFor();
    return `tx ${tx.source}`;
  });

  // ── Duplicates: identical alerts with different references ──
  for (const [i, amt] of [711, 712, 713].entries()) {
    await api('POST', '/api/v1/import/paste', sms(`${amt}.00`, `91000000000${i}`, `qadup${i}`));
    await api('POST', '/api/v1/import/paste', sms(`${amt}.00`, `92000000000${i}`, `qadup${i}`));
  }
  const dups = () => api('GET', '/api/v1/duplicates');
  for (const [amt, button, resolution] of [[711, 'Merge Sources', 'MERGE'], [712, 'Keep Both', 'KEPT_BOTH'], [713, 'Dismiss', 'DISMISS']]) {
    await check('transactions', `Duplicates: ${button}`, async () => {
      const before = await dups();
      const dup = before.find((d) => d.primaryTx.amount === amt);
      assert(dup, `no duplicate candidate for ${amt} (${before.length} pending)`);
      await go(page, '/transactions?tab=review&sub=duplicates');
      const card = page.locator('.card, section, div').filter({ has: page.getByRole('button', { name: button }) }).filter({ hasText: `${amt}.00` }).last();
      const r = await call(page, 'POST', /\/duplicates\//, () => card.getByRole('button', { name: button }).click());
      ok(r, resolution);
      assert(!(await dups()).some((d) => d.id === dup.id), 'candidate still pending');
      const left = (await list()).filter((x) => x.amount === amt);
      return `${button}: ${left.map((x) => x.status).join(',')}; sent ${r.sent ?? new URL(r.url).search}`;
    });
  }

  await context.close();
}
