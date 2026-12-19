// Action-parity run (QA_CHECKLIST §7a) against the throwaway stack: performs each action in the UI, then
// checks the response status and the persisted state through the API. It mutates data: reset and reseed
// before and after. Env: ADMIN_PW, USER_PW, FIXTURES (dir with statement.csv, statement-plain.pdf,
// statement-locked.pdf [password fixture123]). Args: section names to run (default all). See README.md.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(new URL('../../../frontend/package.json', import.meta.url));
const { chromium } = require('@playwright/test');

const BASE = 'http://localhost:5199';
const FIX = process.env.FIXTURES;
const only = process.argv.slice(2);
const results = [];
const problems = [];

const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const browser = await chromium.launch({ channel: 'chrome' });

async function session(email, password, opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true, ...opts });
  await context.route((u) => !['localhost', '127.0.0.1'].includes(u.hostname), (r) => { problems.push(`EXTERNAL ${r.request().url().slice(0, 80)}`); r.abort(); });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(`PAGEERROR ${e.message.slice(0, 200)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`console ${m.text().slice(0, 200)}`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  const api = async (method, path, data, raw = false) => {
    await context.request.get(`${BASE}/api/v1/health`);
    const token = (await context.cookies()).find((c) => c.name === 'XSRF-TOKEN')?.value ?? '';
    const res = await context.request.fetch(BASE + path, { method, data, headers: { 'X-XSRF-TOKEN': token } });
    if (raw) return res.status();
    const body = await res.json().catch(() => null);
    if (!res.ok()) throw new Error(`${method} ${path} -> ${res.status()} ${JSON.stringify(body).slice(0, 200)}`);
    return body?.data ?? body;
  };
  if (email) {
    await page.goto(`${BASE}/login`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('button', { name: /^Account menu/ }).waitFor();
  }
  return { context, page, api };
}

const go = async (page, path) => { await page.goto(BASE + path); await page.waitForLoadState('networkidle'); await page.waitForTimeout(250); };
/** Run the trigger and return the status and body of the request it causes. */
async function call(page, method, pattern, trigger) {
  const wait = page.waitForResponse((r) => r.request().method() === method && pattern.test(new URL(r.url()).pathname + new URL(r.url()).search));
  wait.catch(() => {});
  await trigger();
  const res = await wait;
  const body = await res.json().catch(() => null);
  await page.waitForLoadState('networkidle');
  return { status: res.status(), body: body?.data ?? body, url: res.url(), sent: res.request().postData() };
}
const ok = (r, what) => assert(r.status >= 200 && r.status < 300, `${what}: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
const dialog = (page) => page.getByRole('dialog').last();
const confirm = (page, name) => dialog(page).getByRole('button', { name, exact: true }).click();
/** Row or phone card that contains `text`. */
const row = (page, text) => page.locator('tr, li.mobile-card-item').filter({ hasText: text }).first();
const menu = async (page, scope, label, item) => {
  await scope.getByRole('button', { name: label }).first().click();
  await page.getByRole('button', { name: item, exact: true }).click();
};
const toast = (page, text) => page.getByText(text).first().waitFor({ timeout: 5000 });

let current;
async function check(section, id, fn) {
  if (only.length && !only.includes(section)) return;
  const from = problems.length;
  try {
    const note = await fn();
    results.push({ section, id, status: 'PASS', note: note ?? '', problems: problems.slice(from) });
  } catch (e) {
    const shot = `fail-${section}-${results.length}.png`;
    await current?.screenshot({ path: shot }).catch(() => {});
    results.push({ section, id, status: 'FAIL', note: `${e.message.split('\n').slice(0, 4).join(' | ').slice(0, 400)} [${shot}]`, problems: problems.slice(from) });
    await current?.keyboard.press('Escape').catch(() => {});
  }
  const r = results.at(-1);
  console.log(r.status, section, id, r.note ? `:: ${r.note}` : '', r.problems.length ? `{${[...new Set(r.problems)].join('; ')}}` : '');
}

const shared = { session, go, call, ok, assert, dialog, confirm, row, menu, toast, check, FIX, BASE, readFileSync, writeFileSync, problems, setCurrent: (p) => { current = p; } };
// `states` builds its own data and runs only when named.
for (const name of only.includes('states') ? ['states'] : ['transactions', 'import', 'planning', 'wealth', 'settings', 'access', 'shell']) {
  if (only.length && !only.includes(name)) continue;
  const module = await import(`./functional/${name}.mjs`);
  try {
    await module.default(shared);
  } catch (e) {
    results.push({ section: name, id: 'section aborted', status: 'FAIL', note: e.message.slice(0, 400), problems: [] });
    console.log('ABORT', name, e.message);
  }
}
await browser.close();
writeFileSync(`functional-${only.join('-') || 'all'}.json`, JSON.stringify(results, null, 1));
console.log(`\n${results.filter((r) => r.status === 'PASS').length} pass, ${results.filter((r) => r.status === 'FAIL').length} fail`);
