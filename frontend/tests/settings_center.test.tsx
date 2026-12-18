// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { UserPreferencesProvider } from '../src/context/UserPreferencesContext';
import { SettingsPage } from '../src/features/settings/SettingsPage';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Test harness: these tests render the panels without an AuthProvider; supply an authenticated admin session.
vi.mock('../src/context/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('../src/context/AuthContext')>('../src/context/AuthContext');
  return {
    ...actual,
    useAuth: () => ({
      status: 'authenticated' as const,
      user: { id: 'u-admin', name: 'Admin', email: 'admin@example.test', role: 'ADMIN' as const },
      sessionExpired: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      refreshSession: vi.fn(),
    }),
  };
});

const { mockPrefs, patchPreferencesMock } = vi.hoisted(() => ({
  mockPrefs: {
    language: 'en-IN',
    country: 'IN',
    state: 'KA',
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12H',
    firstDayOfWeek: 'MONDAY',
    defaultCurrency: 'INR',
    currencyDisplayStyle: 'SYMBOL',
    decimalPrecision: 2,
    indianNumberGrouping: true,
    financialYearStartMonth: 4,
    monthlyReportingStartDay: 1,
    defaultTxDateRange: '30D',
    defaultDashboardPeriod: 'MONTH',
    theme: 'light',
    layoutDensity: 'comfortable',
    sidebarCollapsed: false,
    defaultLandingPage: '/',
    chartStyle: 'BAR',
    tableDensity: 'COMFORTABLE',
    reducedMotion: false,
    highContrast: false,
  },
  patchPreferencesMock: vi.fn().mockImplementation(async (patch: Record<string, unknown>) => ({ ...mockPrefs, ...patch })),
}));

// Personal settings API (`/api/v1/me/**`): preferences drive the context; the rest is never reached in this flow.
vi.mock('../src/services/api/me', () => ({
  getPreferences: vi.fn().mockResolvedValue(mockPrefs),
  patchPreferences: (...args: unknown[]) => patchPreferencesMock(...args),
  resetPreferences: vi.fn().mockResolvedValue(mockPrefs),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  listNotificationPreferences: vi.fn().mockResolvedValue([]),
  updateNotificationPreference: vi.fn(),
  changePassword: vi.fn(),
  getSecurityActivity: vi.fn().mockResolvedValue([]),
  listSessions: vi.fn().mockResolvedValue([]),
  revokeSession: vi.fn(),
}));

vi.mock('../src/services/api/settings', () => ({
  loadSettings: vi.fn().mockResolvedValue({
    persons: [{ id: 'P01', name: 'Sanju', monthlyIncome: 100000 }],
    accounts: [],
    rules: [],
    categories: [{ id: 'C01', name: 'Food & Dining' }],
  }),
  deleteRule: vi.fn(),
}));

vi.mock('../src/services/api/settingsCenter', () => ({
  fetchOverview: vi.fn().mockResolvedValue([
    { key: 'profile', title: 'Profile & Preferences', description: 'Identity & INR formatting', status: 'READY', summary: 'INR · DD/MM/YYYY' },
    { key: 'household', title: 'Household & Members', description: 'Members & income', status: 'ATTENTION', summary: '1 quality warning' },
    { key: 'rules', title: 'Transactions & Categorization', description: 'Rules & regex', status: 'ATTENTION', summary: '2 audit issues' },
  ]),
  fetchMembers: vi.fn().mockResolvedValue([
    {
      id: 'P03',
      name: 'Sa',
      monthlyIncome: 12,
      normalizedMonthlyIncome: 12,
      currency: 'INR',
      active: true,
      relationship: 'CHILD',
      incomeType: 'SALARIED',
      incomeFrequency: 'MONTHLY',
      householdContributionPct: 0,
      employmentStatus: 'STUDENT',
      primaryMember: false,
      notes: null,
      archivedAt: null,
      linkedTransactionCount: 0,
      linkedAccountCount: 0,
      qualityWarnings: ['Configured monthly income ₹12 looks suspicious — please verify.'],
    },
  ]),
  fetchRichRules: vi.fn().mockResolvedValue([]),
  fetchRuleAudit: vi.fn().mockResolvedValue([
    {
      ruleId: 'R99',
      pattern: 'MEMBERS LIKE YOU IN THE LAST M',
      merchantName: 'Noise',
      severity: 'HIGH',
      reason: 'Email boilerplate fragment',
      suggestedAction: 'Archive or replace',
    },
  ]),
  fetchHouseholdPreferences: vi.fn().mockResolvedValue({
    id: 'DEFAULT',
    needsPct: 50,
    wantsPct: 30,
    investmentsPct: 20,
    stmtMaxUploadMb: 15,
    aiLocalOnlyMode: true,
  }),
  fetchAccountPrefs: vi.fn().mockResolvedValue([]),
  fetchStorageOverview: vi.fn().mockResolvedValue({ transactions: 120 }),
  fetchDiagnostics: vi.fn().mockResolvedValue({ oauthKeyConfigured: true, pdfVaultKeyConfigured: true }),
  fetchSecurityEvents: vi.fn().mockResolvedValue([]),
}));

async function flush(ms = 40) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

/** Polls until `check` passes: administration sections load their reference data before mounting. */
async function until(check: () => boolean, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (!check() && Date.now() < deadline) await flush(20);
}

describe('Settings & Configuration Center', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    document.documentElement.removeAttribute('data-theme');
    vi.clearAllMocks();
  });

  it('renders the searchable section list, household quality warnings, rules audit, and applies dark theme', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/settings']}>
            <UserPreferencesProvider>
              <SettingsPage />
            </UserPreferencesProvider>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    await flush();

    expect(container.textContent).toContain('Your account, plus household administration.');
    expect(container.querySelector('button[aria-current="page"]')?.textContent).toBe('Profile');
    // Two labelled groups: the admin sees both Personal Settings and Administration.
    expect(container.querySelector('[role="group"][aria-label="Personal Settings"]')).not.toBeNull();
    expect(container.querySelector('[role="group"][aria-label="Administration"]')).not.toBeNull();
    expect(container.textContent).toContain('1 quality warning');

    // Switch to Household section and confirm non-destructive warning for Sa ₹12 is visible
    const householdBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Household & Members'),
    );
    await act(async () => {
      householdBtn?.click();
    });
    await until(() => container.textContent?.includes('Configured monthly income') ?? false);
    expect(container.textContent).toContain('Configured monthly income ₹12 looks suspicious');

    // Switch to Categorization & Rules section and verify Quality Audit renders suspicious rule
    const rulesBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Transactions & Categorization'),
    );
    await act(async () => {
      rulesBtn?.click();
    });
    await until(() => container.textContent?.includes('MEMBERS LIKE YOU') ?? false);
    expect(container.textContent).toContain('MEMBERS LIKE YOU IN THE LAST M');

    // Switch to Personal Preferences (appearance + regional formats), change theme to dark and save
    const appBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Preferences',
    );
    await act(async () => {
      appBtn?.click();
    });
    await flush();
    const themeSelect = container.querySelector('select[aria-label="Theme"]') as HTMLSelectElement;
    await act(async () => {
      themeSelect.value = 'dark';
      themeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();
    const saveAppBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent === 'Save Preferences',
    );
    await act(async () => {
      saveAppBtn?.click();
    });
    await flush();
    // Only the changed field is sent (PATCH), and the theme is applied without a reload.
    expect(patchPreferencesMock).toHaveBeenCalledWith({ theme: 'dark' });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
