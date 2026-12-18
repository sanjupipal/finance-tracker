import { expect, test } from '@playwright/test';
import { PASSWORD, csrfHeaders, expectSignedIn, loginViaUi, registerViaUi, signOut, uniqueEmail } from './helpers';

test.describe('registration, login and session lifecycle', () => {
  test('anonymous visitors are sent to the login page', async ({ page }) => {
    await page.goto('/transactions');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in to Finance Tracker' })).toBeVisible();
  });

  test('register validates input before calling the server', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Name', { exact: true }).fill('Short Pass');
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByLabel('Confirm password').fill('different');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await expect(page.getByText('Password must be at least 8 characters.')).toBeVisible();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('register, refresh keeps the session, logout, then login again', async ({ page }) => {
    const email = uniqueEmail();
    await registerViaUi(page, email);
    await expect(page).toHaveURL(/\/$/);
    await expectSignedIn(page);

    // Browser refresh: the HttpOnly session cookie restores the session without a login.
    await page.reload();
    await expectSignedIn(page);
    await expect(page).toHaveURL(/\/$/);

    // The session cookie is not readable by scripts, and no token is stored in web storage.
    const sessionCookie = (await page.context().cookies()).find((c) => c.name === 'JSESSIONID');
    expect(sessionCookie?.httpOnly).toBe(true);
    expect(sessionCookie?.sameSite).toBe('Lax');
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(storage.toLowerCase()).not.toContain('token');
    expect(storage).not.toContain('JSESSIONID');

    await signOut(page);
    await expect(page).toHaveURL(/\/login$/);

    // After logout, protected pages and the API both reject the browser.
    await page.goto('/transactions');
    await expect(page).toHaveURL(/\/login$/);
    expect((await page.request.get('/api/v1/auth/me')).status()).toBe(401);

    await loginViaUi(page, email, PASSWORD);
    await expectSignedIn(page);
  });

  test('wrong password shows a generic error and stays on the login page', async ({ page }) => {
    const email = uniqueEmail();
    await registerViaUi(page, email);
    await expectSignedIn(page);
    await signOut(page);

    await loginViaUi(page, email, 'WrongPass123');
    await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
    await expect(page).toHaveURL(/\/login$/);

    await loginViaUi(page, `nobody-${email}`, 'WrongPass123');
    await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
  });

  test('duplicate registration is rejected without creating a second account', async ({ page, browser }) => {
    const email = uniqueEmail();
    await registerViaUi(page, email);
    await expectSignedIn(page);

    const second = await browser.newContext();
    const secondPage = await second.newPage();
    await registerViaUi(secondPage, email);
    await expect(secondPage.getByText('An account with this email already exists.')).toBeVisible();
    await second.close();
  });

  test('an expired or revoked session returns the user to login with a notice', async ({ page }) => {
    await registerViaUi(page, uniqueEmail());
    await expectSignedIn(page);

    // Let the first page finish loading, or a request still in flight redirects before the click.
    await page.waitForLoadState('networkidle');

    // Server-side session loss (expiry, revocation, restart) simulated by dropping the cookie.
    await page.context().clearCookies({ name: 'JSESSIONID' });
    await page.getByRole('link', { name: 'Transactions' }).first().click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('Your session has expired. Please sign in again.')).toBeVisible();
  });

  test('login is throttled after repeated failures, even with the right password', async ({ page }) => {
    const email = uniqueEmail();
    await registerViaUi(page, email);
    await signOut(page);

    const headers = await csrfHeaders(page.request, page.context());
    for (let i = 0; i < 5; i += 1) {
      const res = await page.request.post('/api/v1/auth/login', { headers, data: { email, password: 'WrongPass123' } });
      expect(res.status()).toBe(401);
    }
    const locked = await page.request.post('/api/v1/auth/login', { headers, data: { email, password: PASSWORD } });
    expect(locked.status()).toBe(429);
  });
});
