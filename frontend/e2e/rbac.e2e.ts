import { expect, test } from '@playwright/test';
import { csrfHeaders, expectSignedIn, loginViaUi, openAccountMenu, openMore, registerViaUi, uniqueEmail } from './helpers';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;

test.describe('USER role', () => {
  test('admin-only navigation is hidden and admin pages show a 403 page', async ({ page }) => {
    await registerViaUi(page, uniqueEmail());
    await expectSignedIn(page);

    await openMore(page);
    await expect(page.getByRole('link', { name: 'Assistant' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Import & sources' })).toHaveCount(0);
    await openAccountMenu(page);
    await expect(page.getByRole('link', { name: 'Household settings' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Account settings' })).toBeVisible();

    for (const path of ['/settings?section=household', '/assistant', '/import', '/mailbox']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Access denied (403)' })).toBeVisible();
    }

    // Every role reaches Settings for its own account.
    await page.goto('/settings');
    await expect(page.getByText('Access denied (403)')).toHaveCount(0);

    // The Import & Sources tab is not offered, and deep-linking to it falls back to the ledger.
    await page.goto('/transactions?tab=sources');
    // The ledger tab first: the tab list has rendered, so the absence below is meaningful.
    await expect(page.getByRole('tab', { name: 'All Transactions' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Import & Sources' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transactions');
    await expect(page.getByText('Access denied (403)')).toHaveCount(0);
  });

  test('the API enforces roles regardless of what the UI shows', async ({ page }) => {
    await registerViaUi(page, uniqueEmail());
    await expectSignedIn(page);
    const get = (path: string) => page.request.get(path).then((r) => r.status());

    expect(await get('/api/v1/transactions')).toBe(200);
    expect(await get('/api/v1/dashboard/overview')).toBe(200);
    expect(await get('/api/v1/admin/users')).toBe(403);
    expect(await get('/api/v1/mailbox/status')).toBe(403);
    expect(await get('/api/v1/settings-center/overview')).toBe(403);
    expect(await get('/api/v1/chat/widget')).toBe(403);

    // Self-promotion attempts do not work: role is never accepted from the client.
    const headers = await csrfHeaders(page.request, page.context());
    const me = await (await page.request.get('/api/v1/auth/me')).json();
    const promote = await page.request.patch(`/api/v1/admin/users/${me.data.id}/role`, { headers, data: { role: 'ADMIN' } });
    expect(promote.status()).toBe(403);
    expect((await (await page.request.get('/api/v1/auth/me')).json()).data.role).toBe('USER');
  });

  test('anonymous API calls are rejected and mutations need a CSRF token', async ({ request, page }) => {
    expect((await request.get('/api/v1/transactions')).status()).toBe(401);
    expect((await request.get('/api/v1/admin/users')).status()).toBe(401);

    await registerViaUi(page, uniqueEmail());
    await expectSignedIn(page);
    const noCsrf = await page.request.post('/api/v1/transactions', {
      data: { amount: 10, type: 'EXPENSE', merchant: 'NoCsrf' },
    });
    expect(noCsrf.status()).toBe(403);
  });
});

test.describe('ADMIN role', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD are not set');

  test('admin sees admin navigation and can reach admin pages and APIs', async ({ page }) => {
    await loginViaUi(page, ADMIN_EMAIL!, ADMIN_PASSWORD!);
    await expectSignedIn(page);

    await openMore(page);
    await expect(page.getByRole('link', { name: 'Assistant' })).toBeVisible();
    await openAccountMenu(page);
    await expect(page.getByRole('link', { name: 'Household settings' })).toBeVisible();

    // The same locator the USER test expects to be empty does find the tab.
    await page.goto('/transactions?tab=sources');
    await expect(page.getByRole('tab', { name: 'Import & Sources' })).toHaveAttribute('aria-selected', 'true');

    await page.goto('/settings');
    await expect(page.getByText('Access denied (403)')).toHaveCount(0);

    expect((await page.request.get('/api/v1/admin/users')).status()).toBe(200);
    const body = await (await page.request.get('/api/v1/admin/users')).text();
    expect(body).not.toContain('passwordHash');
    expect(body).not.toContain('$2a$');
  });
});
