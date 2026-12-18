// After-captures and per-page probes for the redesigned shell. See README.md.
// Env: ADMIN_PW, USER_PW. Optional: OUT (screenshot dir), AXE_PATH (axe.min.js to inject), METRICS (json file).
// Run against the throwaway stack only, on a freshly seeded database: it raises fixture budgets and
// changes the fixture users' theme preference (restored to light at the end).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('../../../frontend/package.json', import.meta.url));
const { chromium } = require('@playwright/test');

const BASE = 'http://localhost:5199';
const OUT = process.env.OUT ?? fileURLToPath(new URL('../screenshots/after', import.meta.url));
const METRICS = process.env.METRICS ?? 'metrics-after.json';
const AXE = process.env.AXE_PATH ? readFileSync(process.env.AXE_PATH, 'utf8') : null;
mkdirSync(OUT, { recursive: true });

const sections = ['profile', 'security', 'preferences', 'notifications', 'household', 'accounts', 'rules', 'automation', 'budgets', 'statement', 'integrations', 'ai', 'security-events', 'backup', 'diagnostics'];
const adminPages = [
  ['dashboard', '/'], ['tx-ledger', '/transactions'], ['tx-review', '/transactions?tab=review'], ['tx-sources', '/transactions?tab=sources'],
  ['plan-budgets', '/planning?tab=budgets'], ['plan-bills', '/planning?tab=bills'], ['plan-goals', '/planning?tab=goals'], ['insights', '/insights'],
  ['wealth-accounts', '/wealth?tab=accounts'], ['wealth-investments', '/wealth?tab=investments'], ['wealth-cards', '/wealth?tab=cards'],
  ['assistant', '/assistant'], ['settings', '/settings'], ...sections.map((s) => [`settings-${s}`, `/settings?section=${s}`]),
];
const userPages = adminPages.filter(([n]) => !['tx-sources', 'assistant'].includes(n) && (!n.startsWith('settings-') || ['settings-profile', 'settings-security', 'settings-preferences', 'settings-notifications', 'settings-rules'].includes(n)));
// Captured with raised budgets, as the "before" set was (see README).
const RAISED = ['dashboard', 'insights', 'assistant'];
const widths = [1440, 1366, 1280, 1040, 1024, 900, 768, 390, 360, 320];
const shotWidths = [1440, 1366, 768, 390, 360];
const focus = ['dashboard', 'tx-ledger', 'settings', 'wealth-cards'];
const userShots = ['dashboard', 'tx-ledger', 'plan-budgets', 'wealth-cards', 'settings', 'settings-rules'];

/** The committed set: every module at 1440 and 390 in light, a representative subset otherwise. */
function shoot(role, name, width, theme) {
  if (!shotWidths.includes(width)) return false;
  if (role === 'user') return userShots.includes(name) && [1440, 390].includes(width) && (theme === 'light' || name === 'dashboard');
  if (theme === 'light') return [1440, 390].includes(width) || focus.includes(name);
  return [1440, 390].includes(width) && [...focus, 'plan-budgets', 'insights'].includes(name);
}

const report = [];

const probe = () => {
  const vw = document.documentElement.clientWidth;
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('.sr-only,[inert]'); };
  const desc = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/).join('.')}` : '');
  const clipped = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
  const all = [...document.body.querySelectorAll('*')].filter(vis);
  const offenders = [...new Set(all.filter((e) => e.getBoundingClientRect().right > vw + 1 && !clipped(e)).map(desc))].slice(0, 6);
  const controls = all.filter((e) => e.matches('button,a[href],input,select,textarea,summary'));
  const unnamed = controls.filter((e) => !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent.trim() || (e.labels && e.labels.length) || e.title)).map(desc);
  const smallTargets = vw >= 768 ? [] : [...new Set(controls.filter((e) => {
    if (e.matches('input[type=checkbox],input[type=radio]') || (e.tagName === 'A' && getComputedStyle(e).display === 'inline')) return false;
    const r = e.getBoundingClientRect();
    return r.height < 43.5 || r.width < 43.5;
  }).map((e) => `${desc(e)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24)}"`))];
  const tinyText = [...new Set(all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(desc))].slice(0, 5);
  const rawText = [...new Set(document.querySelector('#main, main, body').innerText.match(/\d{4}-\d{2}-\d{2}T\d\d:\d\d|\b[A-Z]{2,}(?:_[A-Z]+)+\b/g) || [])].slice(0, 8);
  return {
    overflowPx: document.documentElement.scrollWidth - vw,
    bodyOverflowX: [getComputedStyle(document.documentElement).overflowX, getComputedStyle(document.body).overflowX].join('/'),
    offenders, unnamed: [...new Set(unnamed)].slice(0, 8), smallTargets: smallTargets.slice(0, 8), smallCount: smallTargets.length,
    tinyText, rawText,
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
    title: document.title,
    navVisible: [...document.querySelectorAll('nav[aria-label="Primary"]')].filter(vis).length,
    theme: document.documentElement.getAttribute('data-theme'),
  };
};

async function axeRun(page) {
  if (!AXE) return null;
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${(n.any[0] || n.all[0] || n.none[0])?.message ?? ''}`.slice(0, 220)) }));
  });
}

const browser = await chromium.launch({ channel: 'chrome' });

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.route((u) => !['localhost', '127.0.0.1'].includes(u.hostname), (r) => r.abort());
  const page = await context.newPage();
  page.errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.errors.push(`console.${m.type()} ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => page.errors.push(`PAGEERROR ${e.message.slice(0, 200)}`));
  page.on('requestfailed', (r) => page.errors.push(`requestfailed ${new URL(r.url()).pathname} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) page.errors.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  return { context, page };
}

const settle = async (page) => {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(350);
};

async function go(page, path) {
  page.errors = [];
  await page.goto(BASE + path);
  await settle(page);
}

const size = (page, w) => page.setViewportSize({ width: w, height: w < 500 ? 844 : 900 });
const snap = (page, name, fullPage = true) => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 60, fullPage });
const forceTheme = async (page, t) => { await page.evaluate((v) => document.documentElement.setAttribute('data-theme', v), t); await page.waitForTimeout(200); };

async function api(context, method, path, data) {
  await context.request.get(`${BASE}/api/v1/health`);
  const token = (await context.cookies()).find((c) => c.name === 'XSRF-TOKEN').value;
  const res = await context.request.fetch(BASE + path, { method, data, headers: { 'X-XSRF-TOKEN': token } });
  if (!res.ok()) throw new Error(`${method} ${path} -> ${res.status()}`);
  return (await res.json()).data;
}

const setTheme = (context, theme) => api(context, 'PATCH', '/api/v1/me/preferences', { theme });

async function guests() {
  const { context, page } = await newPage();
  for (const [name, path] of [['login', '/login'], ['register', '/register']]) {
    await size(page, 1440);
    await go(page, path);
    for (const theme of ['light', 'dark']) {
      await forceTheme(page, theme);
      for (const w of [1440, 390, 320]) {
        await size(page, w);
        await page.waitForTimeout(200);
        if (w !== 320) await snap(page, `guest-${name}-${w}-${theme}`);
        report.push({ role: 'guest', page: name, w, theme, ...(await page.evaluate(probe)), errors: [...new Set(page.errors)], axe: w === 320 ? null : await axeRun(page) });
      }
    }
  }
  await context.close();
}

async function login(page, email, password) {
  await go(page, '/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: /^Account menu/ }).waitFor();
  await settle(page);
}

async function sweep(role, page, context, list) {
  for (const theme of ['light', 'dark']) {
    await setTheme(context, theme);
    for (const [name, path] of list) {
      await size(page, 1440);
      await go(page, path);
      const loadErrors = [...new Set(page.errors)];
      for (const w of widths) {
        await size(page, w);
        await page.waitForTimeout(150);
        if (shoot(role, name, w, theme)) await snap(page, `${role}-${name}-${w}-${theme}`);
        report.push({ role, page: name, w, theme, url: new URL(page.url()).pathname + new URL(page.url()).search, ...(await page.evaluate(probe)), errors: loadErrors, axe: [1440, 390].includes(w) ? await axeRun(page) : null });
      }
    }
    console.log(role, theme, 'done');
  }
  await setTheme(context, 'light');
}

/** Header, Add drawer, More and Profile menus. */
async function states(role, page, context) {
  for (const theme of ['light', 'dark']) {
    await setTheme(context, theme);
    for (const w of [1440, 768, 390]) {
      await size(page, w);
      const suffix = theme === 'light' ? `${w}` : `${w}-dark`;
      const open = [
        ['header', null],
        ['state-quickadd', page.getByRole('button', { name: 'Add income / expense' })],
        ['state-more', page.locator('.more-disclosure > button')],
        ['state-profile', page.getByRole('button', { name: /^Account menu/ })],
      ];
      for (const [name, trigger] of open) {
        await go(page, '/');
        if (trigger) {
          if (!(await trigger.isVisible())) { report.push({ role, page: name, w, theme, missing: true }); continue; }
          await trigger.click();
          await page.waitForTimeout(350);
        }
        if (theme === 'light' || ['header', 'state-more'].includes(name)) await snap(page, `${role}-${name}-${suffix}`, false);
        if (trigger) report.push({ role, page: name, w, theme, ...(await page.evaluate(probe)), errors: [...new Set(page.errors)], axe: await axeRun(page) });
      }
    }
  }
  await setTheme(context, 'light');
}

async function errorStates(page, context) {
  for (const [name, path, glob] of [['dashboard', '/', '**/api/v1/dashboard/overview*'], ['insights', '/insights', '**/api/v1/insights*']]) {
    for (const [w, theme] of [[1440, 'dark'], [390, 'light']]) {
      await setTheme(context, theme);
      await page.route(glob, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"message":"Fixture error"}' }));
      await size(page, w);
      await go(page, path);
      await page.waitForTimeout(2500);
      await snap(page, `state-error-${name}-${w}-${theme}`);
      report.push({ role: 'admin', page: `state-error-${name}`, w, theme, ...(await page.evaluate(probe)), retryButtons: await page.getByRole('button', { name: /retry|try again/i }).count(), headings: await page.locator('main h2').allTextContents(), errors: [...new Set(page.errors)], axe: await axeRun(page) });
      await page.unroute(glob);
    }
  }
  await setTheme(context, 'light');
  await size(page, 900);
  await go(page, '/');
  await snap(page, 'state-no-nav-900', false);
}

await guests();

const admin = await newPage();
await login(admin.page, 'admin@example.test', process.env.ADMIN_PW);
report.push({ role: 'admin', page: 'first-login-theme', w: 1440, ...(await admin.page.evaluate(probe)) });
await sweep('admin', admin.page, admin.context, adminPages.filter(([n]) => !RAISED.includes(n)));
await size(admin.page, 1440);
await go(admin.page, '/');
await snap(admin.page, 'admin-state-budgets-at-risk-1440');
const categories = await api(admin.context, 'GET', '/api/v1/settings/categories');
const category = (re) => (categories.find((c) => re.test(`${c.id} ${c.name}`)) ?? categories[0]).id;
for (const re of [/groc/i, /din|food/i, /shop/i]) await api(admin.context, 'POST', '/api/v1/budgets', { categoryId: category(re), yearMonth: new Date().toISOString().slice(0, 7), budgetAmount: 90000 });
await sweep('admin', admin.page, admin.context, adminPages.filter(([n]) => RAISED.includes(n)));
await states('admin', admin.page, admin.context);
await errorStates(admin.page, admin.context);
await admin.context.close();

const user = await newPage();
await login(user.page, 'user@example.test', process.env.USER_PW);
await sweep('user', user.page, user.context, userPages);
await states('user', user.page, user.context);
await size(user.page, 1440);
await go(user.page, '/assistant');
await snap(user.page, 'user-state-403-1440', false);
await user.context.close();

await browser.close();
writeFileSync(METRICS, JSON.stringify(report));
console.log('records', report.length, 'screenshots in', OUT);
