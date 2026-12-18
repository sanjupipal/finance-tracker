// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/security/role-permissions';
import {
  ADMIN_ENDPOINT_PERMISSIONS,
  isAdminOnly,
  normalizePathname,
  permissionForAdminPath,
} from './backendAccess';
import {
  cleanup,
  clickButton,
  hasText,
  installBackend,
  renderApp,
  settle,
  textOf,
  waitFor,
  type Backend,
} from './helpers';

afterEach(cleanup);

const SRC_ROOT = join(__dirname, '..', '..', 'src');
const PREFERENCES = '/api/v1/me/preferences';

/** Text that only appears once a page's data has loaded, so a missing request is never a crash artefact. */
const MARKERS = {
  overview: 'Safe to spend · next',
  ledger: 'Search & Filter Ledger',
  review: 'Duplicate Candidates (0)',
  sources: 'Step 1 · Multi-Format Statement Engine',
  budgets: 'Budget Period',
  bills: 'Active Tracked Bills',
  goals: 'Create Savings Goal',
  accounts: 'Valuation note fixture',
  investments: 'Total Invested Principal',
  cards: 'Track card statement dues',
  insights: 'Period Spend',
  settings: 'Transaction Automation',
  assistant: 'Suggested Questions',
} as const;

/** Every route a USER can reach, including legacy aliases and tabs, with the content proving it rendered. */
const USER_ROUTES: ReadonlyArray<readonly [string, string]> = [
  ['/', MARKERS.overview],
  ['/dashboard?period=QUARTER', MARKERS.overview],
  ['/transactions', MARKERS.ledger],
  ['/transactions?tab=ledger', MARKERS.ledger],
  ['/transactions?tab=review', MARKERS.review],
  ['/transactions?tab=sources', MARKERS.ledger], // not permitted: falls back to the ledger
  ['/review', MARKERS.review],
  ['/planning', MARKERS.budgets],
  ['/planning?tab=budgets', MARKERS.budgets],
  ['/planning?tab=bills', MARKERS.bills],
  ['/planning?tab=goals', MARKERS.goals],
  ['/budget', MARKERS.budgets],
  ['/subscriptions', MARKERS.bills],
  ['/goals', MARKERS.goals],
  ['/wealth', MARKERS.accounts],
  ['/wealth?tab=accounts', MARKERS.accounts],
  ['/wealth?tab=investments', MARKERS.investments],
  ['/wealth?tab=cards', MARKERS.cards],
  ['/investments', MARKERS.investments],
  ['/credit-cards', MARKERS.cards],
  ['/insights', MARKERS.insights],
];

function describeRequests(backend: Backend): string {
  return backend.requests.map((r) => `${r.method} ${r.pathname}`).join(', ');
}

function dataRequests(backend: Backend) {
  return backend.requests.filter((r) => r.pathname.startsWith('/api/v1') && !r.pathname.startsWith('/api/v1/auth/'));
}

// ── The oracle itself ────────────────────────────────────────────────────────

describe('backend access oracle (guards the guard)', () => {
  it.each([
    ['GET', '/api/v1/dashboard/overview', false],
    ['GET', '/api/v1/dashboard', false],
    ['POST', '/api/v1/transactions/search', false],
    ['POST', '/api/v1/transactions/tx-1/approve', false],
    ['DELETE', '/api/v1/budgets/b1', false],
    ['GET', '/api/v1/credit-cards/recommendations', false],
    ['PATCH', '/api/v1/accounts/a1/balance', false],
    ['GET', '/api/v1/net-worth?personId=P01', false],
    ['GET', '/api/v1/insights', false],
    ['GET', '/api/v1/settings/persons', false],
    ['GET', '/api/v1/settings/accounts', false],
    ['GET', '/api/v1/settings/categories', false],
    ['POST', '/api/v1/settings/person', false],
    ['POST', '/api/v1/settings/account', false],
    ['GET', '/api/v1/me/profile', false],
    ['PATCH', '/api/v1/me/profile', false],
    ['GET', '/api/v1/me/preferences', false],
    ['POST', '/api/v1/me/preferences/reset', false],
    ['PATCH', '/api/v1/me/notification-preferences/budget_alert', false],
    ['POST', '/api/v1/me/password/change', false],
    ['GET', '/api/v1/me/security-activity?limit=20', false],
    ['DELETE', '/api/v1/me/sessions/abc123', false],
    ['GET', '/api/v1/auth/me', false],
    ['POST', '/api/v1/auth/logout', false],
    ['GET', '/not-the-api', false],
    ['PUT', '/api/v1/settings/person/p1', true],
    ['DELETE', '/api/v1/settings/person/p1', true],
    ['PUT', '/api/v1/settings/account/a1', true],
    ['DELETE', '/api/v1/settings/account/a1', true],
    ['POST', '/api/v1/settings/persons', true],
    ['GET', '/api/v1/settings/rules', true],
    ['POST', '/api/v1/settings/rule', true],
    ['GET', '/api/v1/settings/export', true],
    ['POST', '/api/v1/settings/import', true],
    ['GET', '/api/v1/settings/bank-passwords/status', true],
    ['GET', '/api/v1/settings-center/user-preferences', true], // removed server-side; default-deny keeps it ADMIN-only
    ['GET', '/api/v1/settings-center/notifications', true], // removed server-side; default-deny
    ['GET', '/api/v1/settings-center/overview', true],
    ['GET', '/api/v1/import/batches?limit=5', true],
    ['POST', '/api/v1/statements/upload', true],
    ['GET', '/api/v1/mailbox/status?provider=GMAIL', true],
    ['POST', '/api/v1/chat/widget', true],
    ['GET', '/api/v1/assistant/briefing?yearMonth=2026-12', true],
    ['POST', '/assistant/ask', true],
    ['GET', '/api/v1/tags', true],
    ['GET', '/api/v1/admin/users', true],
    ['GET', '/api/v1/something-new', true], // default deny
    ['GET', '/api/v1/net-worth/history', true],
  ])('%s %s -> adminOnly=%s', (method, path, expected) => {
    expect(isAdminOnly(method, path)).toBe(expected);
  });

  it('normalises query strings and trailing slashes', () => {
    expect(normalizePathname('/api/v1/mailbox/status/?provider=GMAIL#x')).toBe('/api/v1/mailbox/status');
  });

  it('maps every admin endpoint row to a permission only ADMIN holds', () => {
    for (const rule of ADMIN_ENDPOINT_PERMISSIONS) {
      expect(ROLE_PERMISSIONS.ADMIN.has(rule.permission), `${rule.prefix} -> ${rule.permission} (ADMIN)`).toBe(true);
      expect(ROLE_PERMISSIONS.USER.has(rule.permission), `${rule.prefix} -> ${rule.permission} (USER)`).toBe(false);
      expect(isAdminOnly('GET', `${rule.prefix}/x`) || isAdminOnly('PUT', `${rule.prefix}/x`), rule.prefix).toBe(true);
    }
  });
});

// ── Runtime: USER must never trigger an admin-only call ──────────────────────

describe('USER never calls an admin-only endpoint', () => {
  it.each(USER_ROUTES)('%s', async (path, marker) => {
    const backend = installBackend({ me: 'USER' });
    const { container } = await renderApp(path);
    await waitFor(() => hasText(container, marker), `"${marker}" on ${path}`);
    await settle(backend);

    // Non-vacuous: the page really rendered and really fetched (so absence is meaningful).
    expect(hasText(container, 'Access denied (403)')).toBe(false);
    expect(dataRequests(backend).length, `no data requests: ${describeRequests(backend)}`).toBeGreaterThan(0);
    expect(backend.adminOnly(), describeRequests(backend)).toEqual([]);
    // Personal preferences are shared (USER + ADMIN, own data): exactly one load per session.
    expect(backend.find(PREFERENCES, 'GET'), describeRequests(backend)).toHaveLength(1);
  });

  it('holds while clicking through every tab and opening the quick-add drawer', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/transactions');
    const { container } = mounted;
    await waitFor(() => hasText(container, MARKERS.ledger), 'ledger');

    await clickButton(container, 'Needs Review & Duplicates');
    await waitFor(() => hasText(container, MARKERS.review), 'review tab');
    await clickButton(container, 'All Transactions');
    await waitFor(() => hasText(container, MARKERS.ledger), 'ledger tab');

    for (const [navLabel, tabs] of [
      ['Budget', [['Bills & Recurring', MARKERS.bills], ['Savings Goals', MARKERS.goals], ['Monthly Budgets', MARKERS.budgets]]],
      ['Investments', [['Investments', MARKERS.investments], ['Credit Cards & Rewards', MARKERS.cards], ['Net Worth & Accounts', MARKERS.accounts]]],
    ] as const) {
      const link = Array.from(container.querySelectorAll<HTMLAnchorElement>('.primary-nav a')).find(
        (a) => a.textContent?.trim() === navLabel,
      );
      await act(async () => {
        link?.click();
      });
      for (const [tabLabel, tabMarker] of tabs) {
        await clickButton(container, tabLabel);
        await waitFor(() => hasText(container, tabMarker), `${tabLabel} tab`);
      }
    }

    await clickButton(container, 'Add Income / Expense');
    await waitFor(() => backend.find('/api/v1/settings/categories').length > 0, 'quick-add reference data');
    await settle(backend);

    expect(backend.adminOnly(), describeRequests(backend)).toEqual([]);
  });

  it('never requests preferences for anonymous, loading, or unrecognised-role sessions', async () => {
    for (const me of [null, 'PENDING', 'SUPERUSER'] as const) {
      const backend = installBackend({ me });
      await renderApp('/');
      await settle(backend);
      expect(backend.find(PREFERENCES), `me=${String(me)}`).toEqual([]);
      expect(backend.adminOnly(), `me=${String(me)}`).toEqual([]);
      await cleanup();
    }
  });

  it('INSIGHTS uses the runway endpoint (shared) instead of the assistant briefing (admin-only)', async () => {
    const backend = installBackend({ me: 'USER' });
    const { container } = await renderApp('/insights');
    await waitFor(() => hasText(container, MARKERS.insights), 'insights');
    await settle(backend);
    expect(backend.find('/api/v1/dashboard/runway').length).toBe(1);
    expect(backend.find('/api/v1/assistant/briefing')).toEqual([]);
  });
});

// ── Runtime: ADMIN does call them (the oracle is not vacuous) ────────────────

describe('ADMIN reaches the admin-only endpoints', () => {
  it.each(USER_ROUTES.filter(([path]) => !path.includes('tab=sources')))(
    '%s loads personal preferences exactly once',
    async (path, marker) => {
      const backend = installBackend({ me: 'ADMIN' });
      const { container } = await renderApp(path);
      await waitFor(() => hasText(container, marker), `"${marker}" on ${path}`);
      await settle(backend);
      expect(backend.find(PREFERENCES, 'GET'), describeRequests(backend)).toHaveLength(1);
      // /api/v1/me/** is shared by both roles, so the oracle must not flag it as admin-only.
      expect(backend.adminOnly().some((request) => request.pathname === PREFERENCES)).toBe(false);
    },
  );

  it('the Import & Sources tab calls mailbox and import endpoints', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderApp('/transactions?tab=sources');
    await waitFor(() => hasText(container, MARKERS.sources), 'sources tab');
    await settle(backend);

    for (const path of [
      '/api/v1/mailbox/status',
      '/api/v1/mailbox/documents',
      '/api/v1/mailbox/jobs',
      '/api/v1/mailbox/emails',
      '/api/v1/mailbox/attachments',
      '/api/v1/import/batches',
      '/api/v1/import/sync-stats',
    ]) {
      expect(backend.find(path, 'GET').length, `${path}: ${describeRequests(backend)}`).toBeGreaterThan(0);
    }
    expect(backend.find(PREFERENCES)).toHaveLength(1);
    expect(backend.adminOnly().length).toBeGreaterThanOrEqual(7); // the seven mailbox/import calls above
  });

  it('the legacy /import and /mailbox aliases open the sources tab', async () => {
    for (const alias of ['/import', '/mailbox']) {
      const backend = installBackend({ me: 'ADMIN' });
      const { container } = await renderApp(alias);
      await waitFor(() => hasText(container, MARKERS.sources), `sources via ${alias}`);
      await settle(backend);
      expect(backend.find('/api/v1/mailbox/status').length).toBeGreaterThan(0);
      await cleanup();
    }
  });

  it('Insights asks for the assistant briefing, not the runway fallback', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderApp('/insights');
    await waitFor(() => hasText(container, MARKERS.insights), 'insights');
    await settle(backend);
    expect(backend.find('/api/v1/assistant/briefing').length).toBe(1);
    expect(backend.find('/api/v1/dashboard/runway')).toEqual([]);
  });

  it('Settings overview loads the settings-center overview; rules load only once an administration section opens', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderApp('/settings');
    await waitFor(() => hasText(container, MARKERS.settings), 'settings');
    await settle(backend);
    expect(backend.find('/api/v1/settings-center/overview').length).toBeGreaterThan(0);
    expect(backend.find('/api/v1/settings/rules')).toEqual([]);

    await clickButton(container, 'Household & Members');
    await settle(backend);
    expect(backend.find('/api/v1/settings/rules').length).toBeGreaterThan(0);
  });

  it('the assistant page loads chat history', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderApp('/assistant');
    await waitFor(() => hasText(container, MARKERS.assistant), 'assistant');
    await settle(backend);
    expect(backend.find(/^\/api\/v1\/chat\//).length).toBeGreaterThan(0);
  });

  it('the oracle flags the ADMIN-only calls it should (and none of the shared ones)', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderApp('/transactions?tab=sources');
    await waitFor(() => textOf(container, 'Import & Sources'), 'tab strip');
    await settle(backend);
    for (const request of backend.requests) {
      const flagged = backend.adminOnly().includes(request);
      const adminPrefix = /^\/api\/v1\/(mailbox|import|statements|settings-center)\b/.test(request.pathname);
      expect(flagged, `${request.method} ${request.pathname}`).toBe(adminPrefix);
    }
  });
});

// ── Static: the service layer and the endpoint matrix stay in sync ───────────

type Call = { file: string; fn: string; method: string; path: string };

const METHOD_BY_FN: Record<string, string> = {
  getJson: 'GET',
  postJson: 'POST',
  postNoBodyJson: 'POST',
  postVoid: 'POST',
  postJsonVoid: 'POST',
  postForm: 'POST',
  patchJson: 'PATCH',
  putJson: 'PUT',
  deleteVoid: 'DELETE',
};

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return listSourceFiles(full);
    return /\.(ts|tsx)$/.test(entry) ? [full] : [];
  });
}

/** `${x}` after a slash is a path segment; any other `${x}` is a query suffix. */
function templateToPath(raw: string): string {
  return raw
    .replace(/(?<=[^/])\$\{[^}]*\}/g, '')
    .replace(/\$\{[^}]*\}/g, 'X')
    .split('?')[0];
}

function extractCalls(): { calls: Call[]; totalCallSites: number } {
  const dir = join(SRC_ROOT, 'services', 'api');
  const names = Object.keys(METHOD_BY_FN).join('|');
  const literal = new RegExp(`\\b(${names})\\s*(?:<[^()]*?>)?\\s*\\(\\s*(?:withMonth\\(\\s*)?(['"\`])(/[^'"\`]*)\\2`, 'g');
  const anyCall = new RegExp(`\\b(${names})\\s*(?:<|\\()`, 'g');
  const calls: Call[] = [];
  let totalCallSites = 0;
  for (const file of listSourceFiles(dir)) {
    const text = readFileSync(file, 'utf8');
    const body = text
      .split('\n')
      .filter((line) => !/^\s*import\b/.test(line) && !/^\s*\/\//.test(line) && !/^\s*\*/.test(line))
      .join('\n');
    totalCallSites += Array.from(body.matchAll(anyCall)).length;
    for (const match of body.matchAll(literal)) {
      calls.push({ file: relative(SRC_ROOT, file), fn: match[1], method: METHOD_BY_FN[match[1]], path: templateToPath(match[3]) });
    }
  }
  return { calls, totalCallSites };
}

describe('service layer endpoint matrix', () => {
  const { calls, totalCallSites } = extractCalls();

  it('finds every HTTP call in src/services/api and each uses a literal path', () => {
    expect(calls.length).toBeGreaterThan(80);
    // A call whose path is not a string literal would be invisible to this matrix.
    expect(calls.length, 'some call sites use a non-literal path; extend the extractor').toBe(totalCallSites);
  });

  it('every call targets a backend-guarded path and is classified by the oracle', () => {
    for (const call of calls) {
      const guarded = call.path.startsWith('/api/v1/') || call.path.startsWith('/assistant');
      expect(guarded, `${call.file}: ${call.method} ${call.path}`).toBe(true);
      expect(typeof isAdminOnly(call.method, call.path)).toBe('boolean');
    }
  });

  it('every admin-only call is covered by a permission mapping that USER lacks and ADMIN holds', () => {
    const adminCalls = calls.filter((call) => isAdminOnly(call.method, call.path));
    expect(adminCalls.length).toBeGreaterThan(40);
    const unmapped = adminCalls
      .filter((call) => permissionForAdminPath(call.path) === undefined)
      .map((call) => `${call.file}: ${call.method} ${call.path}`);
    expect(unmapped, 'add a row to ADMIN_ENDPOINT_PERMISSIONS in tests/security/backendAccess.ts').toEqual([]);

    for (const call of adminCalls) {
      const permission = permissionForAdminPath(call.path);
      if (!permission) continue;
      expect(ROLE_PERMISSIONS.USER.has(permission), `USER holds ${permission} for ${call.method} ${call.path}`).toBe(false);
      expect(ROLE_PERMISSIONS.ADMIN.has(permission), `ADMIN lacks ${permission} for ${call.method} ${call.path}`).toBe(true);
    }
  });

  it('the shared calls are the household-finance endpoints (sanity check on the split)', () => {
    const shared = calls.filter((call) => !isAdminOnly(call.method, call.path));
    expect(shared.length).toBeGreaterThan(40);
    expect(shared.some((call) => call.path === '/api/v1/transactions')).toBe(true);
    expect(shared.some((call) => call.path.startsWith('/api/v1/mailbox'))).toBe(false);
    expect(shared.some((call) => call.path.startsWith('/api/v1/settings-center'))).toBe(false);
  });
});

// ── Static: roles are never compared outside the security module ─────────────

describe('no ad-hoc role checks outside src/security', () => {
  /** Chat transcript entries carry `role: 'USER' | 'ASSISTANT'`; that is a speaker, not an account role. */
  const CHAT_SPEAKER_FILES = new Set([
    join('features', 'assistant', 'AssistantPage.tsx'),
    join('components', 'common', 'FloatingChat.tsx'),
    join('types', 'domain.ts'),
  ]);
  const SESSION_FILE = join('context', 'AuthContext.tsx');

  function stripComments(text: string): string {
    return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  }

  const files = listSourceFiles(SRC_ROOT)
    .map((full) => ({ rel: relative(SRC_ROOT, full), full }))
    .filter(({ rel }) => !rel.startsWith(`security${sep}`));

  it('scans the whole source tree', () => {
    expect(files.length).toBeGreaterThan(60);
  });

  it("contains no 'ADMIN' literal and no isAdmin outside src/security and AuthContext", () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      if (rel === SESSION_FILE) continue;
      const code = stripComments(readFileSync(full, 'utf8'));
      if (/['"`]ADMIN['"`]/.test(code)) offenders.push(`${rel}: 'ADMIN' literal`);
      if (/\bisAdmin\b/.test(code)) offenders.push(`${rel}: isAdmin`);
    }
    expect(offenders).toEqual([]);
  });

  it("contains no 'USER' role literal except chat speakers (explicit allowlist)", () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      if (rel === SESSION_FILE || CHAT_SPEAKER_FILES.has(rel)) continue;
      const code = stripComments(readFileSync(full, 'utf8'));
      if (/['"`]USER['"`]/.test(code)) offenders.push(`${rel}: 'USER' literal`);
    }
    expect(offenders).toEqual([]);
  });

  it('does not compare a user role to a string literal anywhere', () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      if (CHAT_SPEAKER_FILES.has(rel)) continue; // `r.role === 'USER'` on chat messages
      const code = stripComments(readFileSync(full, 'utf8'));
      if (/\brole\s*[!=]==?\s*['"`]/.test(code) || /['"`]\s*[!=]==?\s*[\w.]*\brole\b/.test(code)) {
        offenders.push(rel);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the allowlisted files only use the chat-speaker role strings', () => {
    for (const rel of CHAT_SPEAKER_FILES) {
      const code = stripComments(readFileSync(join(SRC_ROOT, rel), 'utf8'));
      expect(/['"`]ADMIN['"`]/.test(code), rel).toBe(false);
      expect(/\bisAdmin\b/.test(code), rel).toBe(false);
    }
  });
});
