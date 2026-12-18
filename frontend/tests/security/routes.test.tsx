// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { ROUTE_POLICIES } from '../../src/security/route-permissions';
import {
  FORBIDDEN_TEXT,
  cleanup,
  clickButton,
  field,
  hasText,
  installBackend,
  renderApp,
  settle,
  textOf,
  typeInto,
  waitFor,
} from './helpers';

afterEach(cleanup);

/** Text that only appears once a page's data has loaded, so "present" proves a real render. */
const MARKERS = {
  overview: 'Financial Overview',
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

const ALL_MARKERS = Object.values(MARKERS);

function expectNoPageContent(container: HTMLElement) {
  for (const marker of ALL_MARKERS) {
    expect(hasText(container, marker), `unexpected page content "${marker}"`).toBe(false);
  }
}

describe('ADMIN route access', () => {
  it.each([
    ['/assistant', MARKERS.assistant],
    ['/settings', MARKERS.settings],
    ['/import', MARKERS.sources],
    ['/mailbox', MARKERS.sources],
  ])('opens %s', async (path, marker) => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderApp(path);
    await waitFor(() => hasText(container, marker), `${marker} on ${path}`);
    expect(hasText(container, FORBIDDEN_TEXT)).toBe(false);
    await settle(backend);
  });
});

describe('USER denied on ADMIN-only routes', () => {
  it.each(['/assistant', '/import', '/mailbox'])(
    'shows Access denied (403) at %s and never renders or fetches the page',
    async (path) => {
      const backend = installBackend({ me: 'USER' });
      const mounted = await renderApp(path);
      await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), `403 page on ${path}`);
      await settle(backend);

      expect(mounted.location().pathname).toBe(path); // rendered in place, not redirected
      expect(textOf(mounted.container, 'Signed in as: Member')).not.toBeNull();
      expectNoPageContent(mounted.container);
      expect(backend.adminOnly()).toEqual([]);
    },
  );
});

describe('USER personal settings (/settings is open to every signed-in role)', () => {
  it('shows Personal Settings only and never requests an administrative endpoint', async () => {
    const backend = installBackend({ me: 'USER' });
    const { container } = await renderApp('/settings');
    await waitFor(() => hasText(container, 'Settings Overview'), 'settings overview');
    await settle(backend);

    expect(hasText(container, FORBIDDEN_TEXT)).toBe(false);
    expect(hasText(container, 'Personal Settings')).toBe(true);
    expect(hasText(container, 'Administration')).toBe(false);
    for (const title of ['Profile', 'Security', 'Preferences', 'Notifications']) {
      expect(textOf(container, title), `personal section "${title}"`).not.toBeNull();
    }
    expect(hasText(container, MARKERS.settings)).toBe(false); // admin-only "Transaction Automation" card
    expect(backend.adminOnly()).toEqual([]);
    expect(backend.find('/api/v1/me/preferences', 'GET')).toHaveLength(1);
  });

  it.each(['rules', 'household', 'accounts', 'automation', 'budgets', 'statement', 'integrations', 'ai', 'security-events', 'backup', 'diagnostics'])(
    '/settings?section=%s shows Access denied (403) in place and fetches nothing administrative',
    async (section) => {
      const backend = installBackend({ me: 'USER' });
      const mounted = await renderApp(`/settings?section=${section}`);
      await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), `403 page for section ${section}`);
      await settle(backend);

      expect(mounted.location().pathname).toBe('/settings');
      expect(mounted.location().search).toBe(`?section=${section}`); // in place, not redirected
      expect(textOf(mounted.container, 'Signed in as: Member')).not.toBeNull();
      expect(backend.adminOnly()).toEqual([]);
    },
  );

  it('an unknown section falls back to the overview and the legacy appearance key opens Preferences', async () => {
    const backend = installBackend({ me: 'USER' });
    const unknown = await renderApp('/settings?section=nope');
    await waitFor(() => hasText(unknown.container, 'Settings Overview'), 'overview for unknown section');
    expect(hasText(unknown.container, FORBIDDEN_TEXT)).toBe(false);
    await cleanup();

    const legacy = installBackend({ me: 'USER' });
    const mounted = await renderApp('/settings?section=appearance');
    await waitFor(() => hasText(mounted.container, 'Appearance & Accessibility'), 'preferences via legacy key');
    await settle(legacy);
    expect(legacy.adminOnly()).toEqual([]);
    expect(backend.adminOnly()).toEqual([]);
  });
});

describe('USER allowed routes', () => {
  it.each([
    ['/', MARKERS.overview],
    ['/transactions', MARKERS.ledger],
    ['/planning', MARKERS.budgets],
    ['/wealth', MARKERS.accounts],
    ['/insights', MARKERS.insights],
    ['/review', MARKERS.review],
    ['/budget', MARKERS.budgets],
    ['/goals', MARKERS.goals],
    ['/subscriptions', MARKERS.bills],
    ['/investments', MARKERS.investments],
    ['/credit-cards', MARKERS.cards],
  ])('renders %s', async (path, marker) => {
    const backend = installBackend({ me: 'USER' });
    const { container } = await renderApp(path);
    await waitFor(() => hasText(container, marker), `${marker} on ${path}`);
    expect(hasText(container, FORBIDDEN_TEXT)).toBe(false);
    await settle(backend);
    expect(backend.adminOnly()).toEqual([]);
  });
});

describe('unrecognised role', () => {
  const protectedPaths = ROUTE_POLICIES.filter((policy) => policy.access === 'protected').map((policy) => policy.path);

  it.each(protectedPaths)('SUPERUSER is denied at %s and nothing but /me is requested', async (path) => {
    const backend = installBackend({ me: 'SUPERUSER' });
    const mounted = await renderApp(path);
    // /dashboard is a redirect alias: it lands on '/', which must be denied as well.
    await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), `403 for SUPERUSER on ${path}`);
    await settle(backend);

    expectNoPageContent(mounted.container);
    expect(textOf(mounted.container, 'Signed in as: Member')).toBeNull();
    expect(textOf(mounted.container, 'Signed in as: Administrator')).toBeNull();
    expect(backend.requests.map((request) => request.pathname)).toEqual(['/api/v1/auth/me']);
  });

  it('is denied for lower-case or padded role strings too', async () => {
    for (const role of ['admin', 'ADMIN ', 'Admin']) {
      const backend = installBackend({ me: role });
      const mounted = await renderApp('/assistant');
      await waitFor(() => textOf(mounted.container, FORBIDDEN_TEXT), `403 for role "${role}"`);
      await settle(backend);
      expect(backend.requests.map((request) => request.pathname)).toEqual(['/api/v1/auth/me']);
      await cleanup();
    }
  });
});

describe('unauthenticated visitors', () => {
  it('are redirected to /login with the destination preserved', async () => {
    const backend = installBackend({ me: null });
    const mounted = await renderApp('/transactions?tab=review');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);

    expect(mounted.location().pathname).toBe('/login');
    expect(mounted.location().state).toMatchObject({ from: '/transactions?tab=review' });
    expectNoPageContent(mounted.container);
    expect(backend.requests.map((request) => request.pathname)).toEqual(['/api/v1/auth/me']);
  });

  async function signIn(container: HTMLElement) {
    await waitFor(() => textOf(container, 'Sign in to Finance Tracker'), 'login page');
    await typeInto(field(container, 'Email'), 'someone@example.test');
    await typeInto(field(container, 'Password'), 'correct-horse');
    await clickButton(container, 'Sign in');
  }

  // Regression: GuestRoute used to redirect to `/` before LoginPage's navigate(from) ran, losing the
  // remembered destination. GuestRoute now honours `from` when the role may open it.
  it('lands on `from` after login when their role may open it', async () => {
    const backend = installBackend({ me: null, login: 'USER' });
    const mounted = await renderApp('/transactions?tab=review');
    await signIn(mounted.container);
    await waitFor(() => hasText(mounted.container, MARKERS.review), 'review tab after login');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/transactions');
    expect(mounted.location().search).toBe('?tab=review');
  });

  it('fall back to / after login when their role may not open `from`', async () => {
    const backend = installBackend({ me: null, login: 'USER' });
    const mounted = await renderApp('/assistant');
    await signIn(mounted.container);
    await waitFor(() => hasText(mounted.container, MARKERS.overview), 'overview after login');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/');
    expect(hasText(mounted.container, FORBIDDEN_TEXT)).toBe(false);
    expect(backend.adminOnly()).toEqual([]);
  });

  it('fall back to / when `from` is a tab their role may not open', async () => {
    const backend = installBackend({ me: null, login: 'USER' });
    const mounted = await renderApp('/transactions?tab=sources');
    await signIn(mounted.container);
    await waitFor(() => hasText(mounted.container, MARKERS.overview), 'overview after login');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/');
    expect(mounted.location().search).toBe('');
  });

  it('ADMIN lands on an admin-only `from` after login', async () => {
    const backend = installBackend({ me: null, login: 'ADMIN' });
    const mounted = await renderApp('/assistant');
    await signIn(mounted.container);
    await waitFor(() => hasText(mounted.container, MARKERS.assistant), 'assistant after login');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/assistant');
  });

  it('never makes a protected data request before login', async () => {
    const backend = installBackend({ me: null, login: 'USER' });
    const mounted = await renderApp('/');
    await waitFor(() => textOf(mounted.container, 'Sign in to Finance Tracker'), 'login page');
    await settle(backend);
    expect(backend.requests.map((request) => request.pathname)).toEqual(['/api/v1/auth/me']);
  });
});

describe('while the session is being checked', () => {
  it.each(['/', '/assistant', '/transactions?tab=sources'])('%s renders no protected content', async (path) => {
    const backend = installBackend({ me: 'PENDING' });
    const mounted = await renderApp(path);
    await waitFor(() => textOf(mounted.container, 'Checking your session...'), 'loading text');
    await settle(backend);

    expectNoPageContent(mounted.container);
    expect(hasText(mounted.container, FORBIDDEN_TEXT)).toBe(false);
    expect(mounted.container.querySelector('.top-nav')).toBeNull();
    expect(mounted.location().pathname).toBe(path.split('?')[0]); // no premature redirect to /login
    expect(backend.requests.map((request) => request.pathname)).toEqual(['/api/v1/auth/me']);
  });
});

describe('legacy aliases and unknown paths', () => {
  it('/dashboard redirects to / and keeps the query string', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/dashboard?period=QUARTER&person=P01');
    await waitFor(() => hasText(mounted.container, MARKERS.overview), 'overview');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/');
    expect(mounted.location().search).toBe('?period=QUARTER&person=P01');
    const overview = backend.find('/api/v1/dashboard/overview')[0];
    expect(overview.search).toContain('periodType=QUARTER');
    expect(overview.search).toContain('personId=P01');
  });

  it('an unknown path falls back to the overview', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/nope/at/all');
    await waitFor(() => hasText(mounted.container, MARKERS.overview), 'overview');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/');
  });

  it('signed-in users are bounced away from /login', async () => {
    const backend = installBackend({ me: 'USER' });
    const mounted = await renderApp('/login');
    await waitFor(() => hasText(mounted.container, MARKERS.overview), 'overview');
    await settle(backend);
    expect(mounted.location().pathname).toBe('/');
  });
});
