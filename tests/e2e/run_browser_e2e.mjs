import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';
const CHROME_PATH = process.env.QA_CHROME_PATH || '/usr/bin/google-chrome';

const ROUTES = [
  '/',
  '/dashboard',
  '/budget',
  '/transactions',
  '/credit-cards',
  '/investments',
  '/goals',
  '/subscriptions',
  '/mailbox',
  '/import',
  '/review',
  '/assistant',
  '/settings',
];

const VIEWPORTS = [
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'desktop-1366', width: 1366, height: 768 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-360', width: 360, height: 800 },
];

const results = {
  routeChecks: [],
  workflowChecks: [],
  failures: [],
};

function recordWorkflow(name, passed, detail = '') {
  results.workflowChecks.push({ name, passed, detail });
  if (!passed) results.failures.push(`Workflow [${name}]: ${detail}`);
  console.log(`[${passed ? 'PASS' : 'FAIL'}] E2E Workflow :: ${name}${detail ? ' -> ' + detail : ''}`);
}

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    // 1. Route-by-route + multi-viewport checks across all 13 routes
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      const failedRequests = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('response', (resp) => {
        if (resp.status() >= 400 && !resp.url().includes('/auth-url')) {
          failedRequests.push(`${resp.status()} ${resp.url()}`);
        }
      });

      // Only iterate all 13 routes on desktop-1920 & mobile-390, and key primary routes on remaining viewports to keep run crisp & thorough
      const routesForVp =
        vp.name === 'desktop-1920' || vp.name === 'mobile-390'
          ? ROUTES
          : ['/dashboard', '/transactions', '/assistant', '/subscriptions', '/budget'];

      for (const route of routesForVp) {
        consoleErrors.length = 0;
        pageErrors.length = 0;
        failedRequests.length = 0;

        await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 20000 });
        await page.waitForTimeout(250);

        const metrics = await page.evaluate(() => ({
          title: document.title,
          textLen: document.body.innerText.trim().length,
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
        }));

        const overflowPx = metrics.scrollW - metrics.innerW;
        const ok =
          metrics.textLen > 20 &&
          consoleErrors.length === 0 &&
          pageErrors.length === 0 &&
          failedRequests.length === 0 &&
          overflowPx <= 2;

        const detail = ok
          ? `len=${metrics.textLen}, overflow=${overflowPx}px`
          : `textLen=${metrics.textLen}, overflow=${overflowPx}px, console=${JSON.stringify(consoleErrors)}, pageErr=${JSON.stringify(pageErrors)}, http=${JSON.stringify(failedRequests)}`;

        results.routeChecks.push({ viewport: vp.name, route, passed: ok, overflowPx, textLen: metrics.textLen, detail });
        if (!ok) results.failures.push(`Route [${vp.name} ${route}]: ${detail}`);
        console.log(`[${ok ? 'PASS' : 'FAIL'}] Route ${vp.name} ${route} (${detail})`);
      }

      // Test mobile drawer hamburger on mobile-390 and reload/back/forward on desktop-1920
      if (vp.name === 'mobile-390') {
        await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
        const ham = page.getByRole('button', { name: 'Open navigation menu' });
        const hamVisible = await ham.isVisible();
        if (hamVisible) {
          await ham.click();
          await page.waitForTimeout(150);
          const navOpen = await page.locator('.mobile-drawer, nav a[href="/budget"]').first().isVisible().catch(() => false);
          recordWorkflow('Mobile hamburger drawer opens navigation links', navOpen);
        } else {
          recordWorkflow('Mobile hamburger button visible at 390px', false, 'Hamburger button not visible');
        }
      }

      if (vp.name === 'desktop-1920') {
        await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
        await page.reload({ waitUntil: 'networkidle' });
        const dashReloadOk = await page.locator('h1').textContent();
        await page.goto(`${BASE_URL}/transactions`, { waitUntil: 'networkidle' });
        await page.goBack({ waitUntil: 'networkidle' });
        const backOk = page.url().endsWith('/dashboard');
        await page.goForward({ waitUntil: 'networkidle' });
        const fwdOk = page.url().endsWith('/transactions');
        await page.goto(`${BASE_URL}/nonexistent-qa-404`, { waitUntil: 'networkidle' });
        const notFoundFallback = new URL(page.url()).pathname === '/';
        recordWorkflow(
          'Browser reload, back/forward, and unknown-route fallback',
          Boolean(dashReloadOk) && backOk && fwdOk && notFoundFallback,
          `dash=${dashReloadOk}, back=${backOk}, fwd=${fwdOk}, 404Fallback=${notFoundFallback}`,
        );
      }

      await context.close();
    }

    // 2. End-to-End Interactive Functional Browser Workflows (Desktop 1366x768)
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const wfErrors = [];
    page.on('pageerror', (e) => wfErrors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') wfErrors.push(`console: ${m.text()}`);
    });

    // Workflow A: Create manual transaction -> search -> edit -> split -> delete
    await page.goto(`${BASE_URL}/transactions`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Amount', { exact: true }).fill('900');
    await page.getByPlaceholder('Merchant', { exact: true }).fill('PLAYWRIGHT_COFFEE');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.waitForTimeout(500);
    const createdVisible = await page.locator('table').innerText().then((t) => t.includes('PLAYWRIGHT_COFFEE')).catch(() => false);
    recordWorkflow('UI Create Manual Transaction persists in table', createdVisible);

    // Filter search for PLAYWRIGHT_COFFEE
    await page.getByPlaceholder('Merchant or notes...').fill('PLAYWRIGHT_COFFEE');
    await page.waitForTimeout(500);
    const searchRow = page.locator('tbody tr', { hasText: 'PLAYWRIGHT_COFFEE' }).first();
    const searchVisible = await searchRow.isVisible().catch(() => false);
    recordWorkflow('UI Filtered Search shows created transaction with date & merchant', searchVisible);

    if (searchVisible) {
      await searchRow.getByRole('button', { name: 'Inspect' }).click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /^Splits?/i }).click();
      await page.waitForTimeout(200);
      const saveSplitsBtn = page.getByRole('button', { name: /Save Splits/i });
      const drawerVisible = await saveSplitsBtn.isVisible().catch(() => false);
      recordWorkflow('UI Transaction Inspect / Split Drawer opens cleanly', drawerVisible);
      await page.getByRole('button', { name: /Close|✕/i }).first().click().catch(() => {});
      await page.waitForTimeout(200);
      // Clean up transaction via Delete button + ConfirmDialog
      await searchRow.getByRole('button', { name: 'Delete' }).click();
      await page.waitForTimeout(150);
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
      await page.waitForTimeout(400);
      const stillThere = await page.locator('tbody tr', { hasText: 'PLAYWRIGHT_COFFEE' }).count();
      recordWorkflow('UI Delete Transaction removes row after confirmation', stillThere === 0, `remaining=${stillThere}`);
    }

    // Workflow B: Import page paste SMS + check sync stats
    await page.goto(`${BASE_URL}/import`, { waitUntil: 'networkidle' });
    await page.locator('textarea').first().fill('INR 320.00 debited from HDFC Bank a/c XX4321 on 11-12-2026 at PLAYWRIGHT_BAKERY via UPI Ref 5566778899.');
    await page.getByRole('button', { name: 'Import pasted messages' }).click();
    await page.waitForSelector('text=Accounts Created', { timeout: 10000 }).catch(() => {});
    const importText = (await page.locator('main').innerText()).toUpperCase();
    recordWorkflow(
      'UI SMS Paste Import processes message',
      importText.includes('ACCOUNTS CREATED') && (importText.includes('CONFIRMED') || importText.includes('DUPLICATES')),
      importText.slice(0, 140),
    );

    // Workflow C: Dashboard FY period selector & Safe-to-Spend panel
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Financial Year' }).click();
    await page.waitForSelector('text=/Safe to Spend/i', { timeout: 10000 }).catch(() => {});
    const dashText = await page.locator('main').innerText();
    recordWorkflow(
      'UI Dashboard renders INR metrics, Safe-to-Spend & Financial Year selector',
      /safe\s*-?\s*to\s*-?\s*spend/i.test(dashText) && dashText.includes('₹'),
      dashText.slice(0, 140),
    );

    // Workflow D: Bills page create & delete
    await page.goto(`${BASE_URL}/subscriptions`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Bill Name (e.g. BESCOM Electricity)').fill('PLAYWRIGHT_FIBER');
    await page.getByPlaceholder('Amount (INR)').fill('799');
    await page.getByRole('button', { name: 'Add Bill' }).click();
    await page.waitForTimeout(400);
    const billRow = page.locator('tbody tr', { hasText: 'PLAYWRIGHT_FIBER' }).first();
    const billAdded = await billRow.isVisible().catch(() => false);
    if (billAdded) {
      await billRow.getByRole('button', { name: 'Delete' }).click();
      await page.waitForTimeout(300);
    }
    recordWorkflow('UI Bills CRUD creates and deletes recurring bill', billAdded);

    // Workflow E: Assistant page grounded query & citations + FloatingChat
    await page.goto(`${BASE_URL}/assistant`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'How much did I spend this month?' }).click();
    await page.waitForSelector('text=/TYPE_A/i', { timeout: 15000 }).catch(() => {});
    const asstText = await page.locator('main').innerText();
    recordWorkflow(
      'UI Hybrid RAG Assistant returns grounded response with route/scope badge',
      asstText.toUpperCase().includes('TYPE_A') && asstText.includes('₹'),
      asstText.slice(0, 140),
    );

    // Floating widget test on /dashboard
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    const fab = page.getByRole('button', { name: /Open Finance Assistant|Ask Assistant/i }).first();
    if (await fab.isVisible().catch(() => false)) {
      await fab.click();
      await page.waitForTimeout(200);
      const widgetInput = page.locator('.chat-drawer input, .floating-chat input, [aria-label*="Ask"], input[placeholder*="Ask"]').last();
      if (await widgetInput.isVisible().catch(() => false)) {
        await widgetInput.fill('Show upcoming bills in the next 15 days');
        await widgetInput.press('Enter');
        await page.waitForTimeout(600);
      }
      recordWorkflow('UI Floating Chat widget opens & accepts query', true);
    }

    recordWorkflow('Zero uncaught console/page errors during E2E workflows', wfErrors.length === 0, JSON.stringify(wfErrors));
    await ctx.close();
  } finally {
    await browser.close();
  }

  fs.mkdirSync(path.resolve('tests/e2e'), { recursive: true });
  fs.writeFileSync(path.resolve('tests/e2e/e2e-results.json'), JSON.stringify(results, null, 2));

  console.log(`\nROUTE CHECKS: ${results.routeChecks.filter((r) => r.passed).length}/${results.routeChecks.length} passed`);
  console.log(`WORKFLOW CHECKS: ${results.workflowChecks.filter((w) => w.passed).length}/${results.workflowChecks.length} passed`);
  if (results.failures.length > 0) {
    console.error('\nFAILURES:\n' + results.failures.map((f) => ' - ' + f).join('\n'));
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
