import { expect, test } from '@playwright/test';
import { csrfHeaders, registerViaApi, uniqueEmail } from './helpers';

test('one user can never see or touch another user\'s finance data', async ({ browser }) => {
  const alicePage = await (await browser.newContext()).newPage();
  const bobPage = await (await browser.newContext()).newPage();
  await alicePage.goto('/login');
  await bobPage.goto('/login');
  await registerViaApi(alicePage, uniqueEmail('alice'));
  await registerViaApi(bobPage, uniqueEmail('bob'));

  const marker = `AliceOnly${Date.now()}`;
  const aliceHeaders = await csrfHeaders(alicePage.request, alicePage.context());
  const created = await alicePage.request.post('/api/v1/transactions', {
    headers: aliceHeaders,
    data: { amount: 4321.5, type: 'EXPENSE', merchant: marker, notes: 'private' },
  });
  expect(created.status()).toBe(201);
  const txId: string = (await created.json()).data.id;

  const person = await alicePage.request.post('/api/v1/settings/person', {
    headers: aliceHeaders,
    data: { name: `AliceSpouse${marker}`, monthlyIncome: 987654 },
  });
  expect(person.status()).toBe(201);

  // Alice sees her own data.
  expect(await (await alicePage.request.get('/api/v1/transactions')).text()).toContain(marker);

  // Bob sees none of it in lists, reports or reference data.
  for (const path of ['/api/v1/transactions', '/api/v1/settings/persons', '/api/v1/dashboard/recent', '/api/v1/dashboard/overview', '/api/v1/insights']) {
    const res = await bobPage.request.get(path);
    const text = await res.text();
    expect(text, path).not.toContain(marker);
    expect(text, path).not.toContain('987654');
    expect(text, path).not.toContain(txId);
  }

  // Direct object access by ID reports not found, and mutations are rejected.
  const bobHeaders = await csrfHeaders(bobPage.request, bobPage.context());
  expect((await bobPage.request.get(`/api/v1/transactions/${txId}/source`)).status()).toBe(404);
  expect((await bobPage.request.post(`/api/v1/transactions/${txId}/approve`, { headers: bobHeaders })).status()).toBe(404);
  expect((await bobPage.request.delete(`/api/v1/transactions/${txId}`, { headers: bobHeaders })).status()).toBe(404);
  expect((await bobPage.request.patch(`/api/v1/transactions/${txId}`, { headers: bobHeaders, data: { merchant: 'Hijacked' } })).status()).toBe(404);

  // The record is untouched, and the browser UI for Bob does not render it either.
  expect(await (await alicePage.request.get('/api/v1/transactions')).text()).toContain(marker);
  await bobPage.goto('/transactions');
  await expect(bobPage.getByText(marker)).toHaveCount(0);
});
