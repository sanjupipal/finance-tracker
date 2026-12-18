// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { useAuth, type AuthUser } from '../../src/context/AuthContext';
import { AccountsPanel } from '../../src/features/wealth/AccountsPanel';
import { LedgerPanel } from '../../src/features/transactions/LedgerPanel';
import { PermissionGuard } from '../../src/security/PermissionGuard';
import type { Permission } from '../../src/security/permissions';
import type { Role } from '../../src/security/roles';
import { useActionAccess } from '../../src/security/useAuthorization';
import {
  ACCOUNTS,
  CATEGORIES,
  PERSONS,
  buttonLabels,
  cleanup,
  clickButton,
  findButton,
  hasText,
  installBackend,
  renderWithProviders,
  settle,
  textOf,
  waitFor,
} from './helpers';

/** Lets one test replace the session the app sees, without touching the real AuthProvider for the rest. */
const authMock = vi.hoisted(() => ({ override: null as unknown }));

vi.mock('../../src/context/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('../../src/context/AuthContext')>('../../src/context/AuthContext');
  return {
    ...actual,
    useAuth: () => (authMock.override ?? actual.useAuth()) as ReturnType<typeof actual.useAuth>,
  };
});

afterEach(async () => {
  authMock.override = null;
  await cleanup();
});

/** Pretends the backend issued `role` (which may be a role the frontend does not know). */
function overrideSession(role: string) {
  const user = { id: 'u-x', name: 'X', email: 'x@example.test', role } as unknown as AuthUser;
  authMock.override = {
    status: 'authenticated',
    user,
    sessionExpired: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
  };
}

function StatusProbe() {
  return <i>{`status:${useAuth().status}`}</i>;
}

function Guarded(props: {
  permission?: Permission;
  anyOf?: readonly Permission[];
  allOf?: readonly Permission[];
  role?: Role | readonly Role[];
  fallback?: ReactNode;
}) {
  return (
    <>
      <StatusProbe />
      <PermissionGuard {...props}>
        <b>child</b>
      </PermissionGuard>
    </>
  );
}

async function renderGuard(role: string | null | 'PENDING', ui: ReactNode) {
  const backend = installBackend({ me: role });
  const mounted = await renderWithProviders(<>{ui}</>);
  if (role === 'PENDING') {
    await settle(backend);
  } else {
    await waitFor(
      () => textOf(mounted.container, role === null ? 'status:anonymous' : 'status:authenticated'),
      'auth status',
    );
  }
  return mounted.container;
}

const present = (container: HTMLElement) => textOf(container, 'child') !== null;
const fellBack = (container: HTMLElement) => textOf(container, 'fallback') !== null;

describe('PermissionGuard', () => {
  it('renders children when the permission is held and never the fallback', async () => {
    const c = await renderGuard('USER', <Guarded permission="transactions.create" fallback={<u>fallback</u>} />);
    expect(present(c)).toBe(true);
    expect(fellBack(c)).toBe(false);
  });

  it('renders the fallback (not children) when the permission is missing', async () => {
    const c = await renderGuard('USER', <Guarded permission="assistant.access" fallback={<u>fallback</u>} />);
    expect(present(c)).toBe(false);
    expect(fellBack(c)).toBe(true);
  });

  it('renders nothing by default when denied', async () => {
    const c = await renderGuard('USER', <Guarded permission="mailbox.access" />);
    expect(present(c)).toBe(false);
    expect(c.querySelector('u')).toBeNull();
  });

  it.each(['USER', 'ADMIN'])('with no condition never grants access (%s)', async (role) => {
    const c = await renderGuard(role, <Guarded fallback={<u>fallback</u>} />);
    expect(present(c)).toBe(false);
    expect(fellBack(c)).toBe(true);
  });

  it('treats empty anyOf / allOf lists as "deny"', async () => {
    const c = await renderGuard(
      'ADMIN',
      <>
        <Guarded anyOf={[]} fallback={<u>fallback</u>} />
        <Guarded allOf={[]} fallback={<u>fallback</u>} />
      </>,
    );
    expect(present(c)).toBe(false);
    expect(c.querySelectorAll('u')).toHaveLength(2);
  });

  describe('anyOf', () => {
    it('grants when at least one permission is held', async () => {
      const c = await renderGuard('USER', <Guarded anyOf={['assistant.access', 'transactions.view']} />);
      expect(present(c)).toBe(true);
    });
    it('denies when none is held', async () => {
      const c = await renderGuard('USER', <Guarded anyOf={['assistant.access', 'mailbox.access']} fallback={<u>fallback</u>} />);
      expect(present(c)).toBe(false);
      expect(fellBack(c)).toBe(true);
    });
  });

  describe('allOf', () => {
    it('grants when every permission is held', async () => {
      const c = await renderGuard('USER', <Guarded allOf={['transactions.view', 'transactions.create']} />);
      expect(present(c)).toBe(true);
    });
    it('denies when any one is missing', async () => {
      const c = await renderGuard('USER', <Guarded allOf={['transactions.view', 'assistant.access']} fallback={<u>fallback</u>} />);
      expect(present(c)).toBe(false);
      expect(fellBack(c)).toBe(true);
    });
  });

  describe('role prop', () => {
    it('matches a single role', async () => {
      expect(present(await renderGuard('ADMIN', <Guarded role="ADMIN" />))).toBe(true);
    });
    it('rejects a different role', async () => {
      const c = await renderGuard('USER', <Guarded role="ADMIN" fallback={<u>fallback</u>} />);
      expect(present(c)).toBe(false);
      expect(fellBack(c)).toBe(true);
    });
    it('accepts a list of roles', async () => {
      expect(present(await renderGuard('USER', <Guarded role={['USER', 'ADMIN']} />))).toBe(true);
    });
    it('is ANDed with a permission', async () => {
      const c = await renderGuard('USER', <Guarded role="USER" permission="assistant.access" fallback={<u>fallback</u>} />);
      expect(present(c)).toBe(false);
      expect(fellBack(c)).toBe(true);
    });
  });

  it('renders neither children nor (default) fallback while the session is loading', async () => {
    const c = await renderGuard('PENDING', <Guarded permission="transactions.view" />);
    expect(textOf(c, 'status:loading')).not.toBeNull();
    expect(present(c)).toBe(false);
  });

  it('never renders children while loading, even when a fallback is supplied', async () => {
    const c = await renderGuard('PENDING', <Guarded permission="transactions.view" fallback={<u>fallback</u>} />);
    expect(present(c)).toBe(false);
  });

  it('renders no children when unauthenticated', async () => {
    const c = await renderGuard(null, <Guarded permission="transactions.view" role={['USER', 'ADMIN']} />);
    expect(textOf(c, 'status:anonymous')).not.toBeNull();
    expect(present(c)).toBe(false);
  });

  it('denies an unrecognised role everything, including permissions USER holds', async () => {
    const c = await renderGuard(
      'SUPERUSER',
      <>
        <Guarded permission="transactions.view" fallback={<u>fallback</u>} />
        <Guarded anyOf={['dashboard.view', 'mailbox.access']} fallback={<u>fallback</u>} />
        <Guarded role={['USER', 'ADMIN']} fallback={<u>fallback</u>} />
      </>,
    );
    expect(present(c)).toBe(false);
    expect(c.querySelectorAll('u')).toHaveLength(3);
  });
});

describe('useActionAccess', () => {
  function Access({ permission, reason }: { permission: Permission; reason?: string }) {
    const access = useActionAccess(permission, reason); // `undefined` selects the default reason
    return (
      <>
        <StatusProbe />
        <output data-testid="access">{`${access.allowed}|${access.disabledReason ?? 'none'}`}</output>
      </>
    );
  }
  const read = (c: HTMLElement) => c.querySelector('[data-testid="access"]')?.textContent;

  it('explains a denial with the default reason', async () => {
    const c = await renderGuard('USER', <Access permission="assistant.access" />);
    expect(read(c)).toBe('false|Your role does not allow this action.');
  });

  it('uses a custom reason', async () => {
    const c = await renderGuard('USER', <Access permission="mailbox.access" reason="Ask an administrator." />);
    expect(read(c)).toBe('false|Ask an administrator.');
  });

  it('has no reason when allowed', async () => {
    const c = await renderGuard('USER', <Access permission="transactions.create" />);
    expect(read(c)).toBe('true|none');
  });

  it('is denied (with a reason) while loading and for unknown roles', async () => {
    expect(read(await renderGuard('PENDING', <Access permission="transactions.view" />))).toBe(
      'false|Your role does not allow this action.',
    );
    await cleanup();
    expect(read(await renderGuard('SUPERUSER', <Access permission="transactions.view" />))).toBe(
      'false|Your role does not allow this action.',
    );
  });
});

describe('AccountsPanel', () => {
  it('USER can add an account and quick-edit a balance but cannot edit or archive', async () => {
    const backend = installBackend({ me: 'USER' });
    const { container } = await renderWithProviders(<AccountsPanel />);
    await waitFor(() => hasText(container, 'HDFC Savings'), 'accounts table');
    await settle(backend);

    const labels = buttonLabels(container);
    expect(labels).toContain('Add Account');
    expect(labels).toContain('Update balance');
    expect(labels).not.toContain('Edit');
    expect(labels).not.toContain('Archive');
    expect(backend.adminOnly()).toEqual([]);
  });

  it('ADMIN also gets Edit and Archive, and Edit loads the account into the form', async () => {
    const backend = installBackend({ me: 'ADMIN' });
    const { container } = await renderWithProviders(<AccountsPanel />);
    await waitFor(() => hasText(container, 'HDFC Savings'), 'accounts table');
    await settle(backend);

    const labels = buttonLabels(container);
    expect(labels).toEqual(expect.arrayContaining(['Add Account', 'Update balance', 'Edit', 'Archive']));
    await clickButton(container, 'Edit');
    expect(hasText(container, 'Edit Account: HDFC Savings')).toBe(true);
    expect(findButton(container, 'Update Account')).not.toBeNull();
  });

  it('a session with an unrecognised role gets no mutating controls at all', async () => {
    const backend = installBackend({ me: 'USER' });
    overrideSession('SUPERUSER');
    const { container } = await renderWithProviders(<AccountsPanel />);
    await waitFor(() => hasText(container, 'HDFC Savings'), 'accounts table');
    await settle(backend);

    const labels = buttonLabels(container);
    for (const forbidden of ['Add Account', 'Update balance', 'Edit', 'Archive']) {
      expect(labels, `unexpected "${forbidden}"`).not.toContain(forbidden);
    }
  });
});

describe('LedgerPanel', () => {
  const TRANSACTIONS = [
    { id: 'tx-1', txDate: '2026-12-10 12:00:00', amount: 450, type: 'EXPENSE', merchant: 'Swiggy', status: 'NEEDS_REVIEW', source: 'GMAIL_SYNC' },
    { id: 'tx-2', txDate: '2026-12-11 14:00:00', amount: 1200, type: 'EXPENSE', merchant: 'Amazon', status: 'CONFIRMED', source: 'MANUAL' },
  ];
  const fixtures = {
    '/api/v1/transactions': TRANSACTIONS,
    '/api/v1/settings/categories': CATEGORIES,
    '/api/v1/settings/persons': PERSONS,
    '/api/v1/settings/accounts': ACCOUNTS,
  };

  const selectAll = (c: HTMLElement) =>
    c.querySelector<HTMLInputElement>('input[aria-label="Select all rows shown"]');

  async function selectEveryRow(c: HTMLElement) {
    await act(async () => {
      selectAll(c)!.click();
    });
  }

  /** The per-row overflow menu, when the session may do anything with a row. */
  async function openRowMenu(c: HTMLElement) {
    const trigger = c.querySelector<HTMLButtonElement>('button[aria-label^="Actions for"]');
    if (trigger) {
      await act(async () => {
        trigger.click();
      });
    }
    return trigger;
  }

  /** The ledger's own "add" control is in the empty state; the global one lives in the header. */
  async function renderEmptyLedger() {
    await cleanup();
    const backend = installBackend({ me: 'USER', fixtures: { ...fixtures, '/api/v1/transactions': [] } });
    const { container } = await renderWithProviders(<LedgerPanel />);
    await waitFor(() => hasText(container, 'No transactions yet'), 'empty ledger');
    await settle(backend);
    return container;
  }

  it('USER (holds transactions.create/update/delete) sees add, delete and bulk controls', async () => {
    const backend = installBackend({ me: 'USER', fixtures });
    const { container } = await renderWithProviders(<LedgerPanel />);
    await waitFor(() => selectAll(container), 'select-all checkbox');
    await settle(backend);

    await openRowMenu(container);
    expect(findButton(container, 'Delete')).not.toBeNull();
    await selectEveryRow(container);
    const bulk = container.querySelector<HTMLElement>('.bulk-bar');
    expect(bulk).not.toBeNull();
    expect(findButton(bulk as HTMLElement, 'Confirm')).not.toBeNull();
    expect(findButton(bulk as HTMLElement, 'Delete')).not.toBeNull();
    expect(backend.adminOnly()).toEqual([]);

    expect(findButton(await renderEmptyLedger(), 'Add transaction')).not.toBeNull();
  });

  it('a session with an unrecognised role gets no create, delete or bulk-mutation controls', async () => {
    const backend = installBackend({ me: 'USER', fixtures });
    overrideSession('SUPERUSER');
    const { container } = await renderWithProviders(<LedgerPanel />);
    await waitFor(() => selectAll(container), 'select-all checkbox');
    await settle(backend);

    expect(await openRowMenu(container)).toBeNull();
    expect(findButton(container, 'Delete')).toBeNull();

    await selectEveryRow(container);
    const bulk = container.querySelector<HTMLElement>('.bulk-bar');
    expect(bulk).not.toBeNull();
    for (const forbidden of ['Confirm', 'Delete', 'Categorize', 'Set Type']) {
      expect(findButton(bulk as HTMLElement, forbidden), `unexpected bulk "${forbidden}"`).toBeNull();
    }
    expect(bulk?.querySelector('select')).toBeNull();

    expect(findButton(await renderEmptyLedger(), 'Add transaction')).toBeNull();
  });
});
