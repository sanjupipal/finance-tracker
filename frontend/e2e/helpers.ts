import { expect, type APIRequestContext, type BrowserContext, type Locator, type Page } from '@playwright/test';

export const PASSWORD = `Pw${Date.now()}x1`;

export function uniqueEmail(prefix = 'e2e-pw'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
}

/** The CSRF cookie is issued on any request; mutating calls must echo it in X-XSRF-TOKEN. */
export async function csrfHeaders(request: APIRequestContext, context: BrowserContext): Promise<Record<string, string>> {
  await request.get('/api/v1/health');
  const cookie = (await context.cookies()).find((c) => c.name === 'XSRF-TOKEN');
  if (!cookie) throw new Error('XSRF-TOKEN cookie was not issued');
  return { 'X-XSRF-TOKEN': cookie.value };
}

export async function registerViaUi(page: Page, email: string, password = PASSWORD, name = 'Playwright User') {
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
}

export async function loginViaUi(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** The profile menu button: it exists only while someone is signed in. */
export const accountButton = (page: Page) => page.getByRole('button', { name: /^Account menu/ });

export async function expectSignedIn(page: Page) {
  await expect(accountButton(page)).toBeVisible();
}

async function openDisclosure(trigger: Locator) {
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
}

export const openAccountMenu = (page: Page) => openDisclosure(accountButton(page));
export const openMore = (page: Page) => openDisclosure(page.locator('.more-disclosure > button'));

export async function signOut(page: Page) {
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
}

export async function registerViaApi(page: Page, email: string, password = PASSWORD) {
  const headers = await csrfHeaders(page.request, page.context());
  const res = await page.request.post('/api/v1/auth/register', {
    headers,
    data: { name: 'API User', email, password, confirmPassword: password },
  });
  expect(res.status()).toBe(201);
  const login = await page.request.post('/api/v1/auth/login', { headers, data: { email, password } });
  expect(login.status()).toBe(200);
}
