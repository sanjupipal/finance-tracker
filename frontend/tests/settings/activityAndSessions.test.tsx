// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  cleanup,
  clickButton,
  findButton,
  hasText,
  renderApp,
  settle,
  waitFor,
  openAccountMenu,
} from '../security/helpers';
import {
  errorResponse,
  installMeBackend,
  sessionsFor,
  toastText,
  toastType,
  type MeBackendOptions,
} from './meBackend';

afterEach(cleanup);

async function openSecurity(options: MeBackendOptions = {}) {
  const fake = installMeBackend(options);
  const mounted = await renderApp('/settings?section=security');
  await waitFor(() => mounted.container.querySelectorAll('tbody tr').length > 0, 'security tables');
  await settle(fake.backend);
  return { ...fake, mounted };
}

const rowsOf = (container: HTMLElement, tableIndex: number): string[] =>
  Array.from(container.querySelectorAll('table')[tableIndex]?.querySelectorAll('tbody tr') ?? []).map(
    (tr) => tr.textContent ?? '',
  );

describe('Recent security activity', () => {
  it('requests the capped list and labels known event types in plain language', async () => {
    const { backend, mounted } = await openSecurity();
    const requests = backend.find('/api/v1/me/security-activity', 'GET');
    expect(requests).toHaveLength(1);
    expect(requests[0].search).toBe('?limit=20');

    const rows = rowsOf(mounted.container, 0);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Password changed');
    expect(rows[0]).toContain('Success');
    expect(rows[1]).toContain('Failed sign-in attempt');
    expect(rows[1]).toContain('Failure');
    expect(rows[2]).toContain('Signed in');
    // Raw enum codes are not shown.
    expect(hasText(mounted.container, 'LOGIN_SUCCESS')).toBe(false);
    expect(hasText(mounted.container, 'PASSWORD_CHANGED')).toBe(false);
  });

  it('labels every documented event type', async () => {
    const types = [
      ['LOGIN_SUCCESS', 'Signed in'],
      ['LOGIN_FAILED', 'Failed sign-in attempt'],
      ['LOGOUT', 'Signed out'],
      ['PASSWORD_CHANGED', 'Password changed'],
      ['PASSWORD_CHANGE_FAILED', 'Password change failed'],
      ['PROFILE_UPDATED', 'Profile updated'],
      ['SESSION_REVOKED', 'Device signed out'],
      ['ROLE_CHANGED', 'Account role changed'],
    ] as const;
    const { mounted } = await openSecurity({
      state: {
        activity: types.map(([eventType], index) => ({
          id: `ev-${index}`,
          eventType,
          outcome: 'SUCCESS',
          createdAt: '2026-12-10T10:00:00Z',
        })),
      },
    });
    const rows = rowsOf(mounted.container, 0);
    types.forEach(([, label], index) => expect(rows[index]).toContain(label));
  });

  it('tolerates unknown event types and outcomes, malformed timestamps and markup in values', async () => {
    const { mounted } = await openSecurity({
      state: {
        activity: [
          { id: 'x1', eventType: 'BRAND_NEW_EVENT', outcome: 'PARTIAL_OK', createdAt: 'not-a-date' },
          { id: 'x2', eventType: '<img src=x onerror=alert(1)>', outcome: 'SUCCESS', createdAt: '2026-12-10T10:00:00Z' },
        ],
      },
    });
    const rows = rowsOf(mounted.container, 0);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Brand new event');
    expect(rows[0]).toContain('Partial ok');
    expect(rows[0]).toContain('—'); // unparseable time
    // The second type is inert text, never an element.
    expect(rows[1]).toContain('<img src=x onerror=alert(1)>');
    expect(mounted.container.querySelector('img')).toBeNull();
  });

  it('shows an empty state when there is no activity', async () => {
    const fake = installMeBackend({ state: { activity: [] } });
    const mounted = await renderApp('/settings?section=security');
    await waitFor(() => hasText(mounted.container, 'No security activity recorded yet.'), 'empty state');
    await settle(fake.backend);
    expect(hasText(mounted.container, 'Recent Security Activity')).toBe(true);
  });
});

describe('Active sessions', () => {
  it('marks this device and offers Revoke only for other devices', async () => {
    const { mounted } = await openSecurity();
    const rows = rowsOf(mounted.container, 1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('This device');
    expect(rows[0]).not.toContain('Revoke');
    expect(rows[1]).toContain('Other device');
    expect(rows[1]).toContain('Revoke');
    const revokeButtons = Array.from(mounted.container.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Revoke',
    );
    expect(revokeButtons).toHaveLength(1);
    // Opaque handles are never printed.
    for (const session of sessionsFor()) expect(hasText(mounted.container, session.id)).toBe(false);
  });

  it('with only the current session there is nothing to revoke', async () => {
    const { mounted } = await openSecurity({ state: { sessions: sessionsFor().slice(0, 1) } });
    expect(findButton(mounted.container, 'Revoke')).toBeNull();
    expect(rowsOf(mounted.container, 1)[0]).toContain('This device');
  });

  it('Revoke asks for confirmation; cancelling sends nothing', async () => {
    const { backend, mounted } = await openSecurity();
    await clickButton(mounted.container, 'Revoke');
    const dialog = mounted.container.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain('Sign out this device?');
    expect(backend.requests.filter((r) => r.method === 'DELETE')).toEqual([]);

    await clickButton(dialog, 'Cancel');
    expect(mounted.container.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await settle(backend);
    expect(backend.requests.filter((r) => r.method === 'DELETE')).toEqual([]);
    expect(rowsOf(mounted.container, 1)).toHaveLength(2);
  });

  it('confirming DELETEs /me/sessions/{id}, refreshes the list and the activity log', async () => {
    const { backend, state, mounted } = await openSecurity();
    await clickButton(mounted.container, 'Revoke');
    await clickButton(mounted.container.querySelector('[role="dialog"]') as HTMLElement, 'Revoke session');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    const deletes = backend.requests.filter((r) => r.method === 'DELETE');
    expect(deletes).toHaveLength(1);
    expect(deletes[0].pathname).toBe('/api/v1/me/sessions/bbbb2222bbbb2222');
    expect(deletes[0].body).toBeNull();
    expect(state.sessions.map((s) => s.id)).toEqual(['aaaa1111aaaa1111']);

    expect(toastText(mounted.container)).toContain('Device signed out.');
    expect(toastType(mounted.container)).toBe('success');
    expect(mounted.container.querySelector('[role="dialog"]')).toBeNull();
    expect(backend.find('/api/v1/me/sessions', 'GET')).toHaveLength(2);
    expect(backend.find('/api/v1/me/security-activity', 'GET')).toHaveLength(2);
    const rows = rowsOf(mounted.container, 1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('This device');
    expect(findButton(mounted.container, 'Revoke')).toBeNull();
    // The current session is untouched: still signed in.
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
  });

  it('a 404 on revoke (already gone) is handled gracefully: dialog closed, error toast, still signed in', async () => {
    const path = '/api/v1/me/sessions/bbbb2222bbbb2222';
    const { backend, mounted } = await openSecurity({
      routes: { [`DELETE ${path}`]: () => errorResponse(404, 'Session not found.', path) },
    });
    await clickButton(mounted.container, 'Revoke');
    await clickButton(mounted.container.querySelector('[role="dialog"]') as HTMLElement, 'Revoke session');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    expect(toastType(mounted.container)).toBe('error');
    expect(toastText(mounted.container)).toContain('Session not found.');
    expect(mounted.container.querySelector('[role="dialog"]')).toBeNull();
    expect(mounted.location().pathname).toBe('/settings');
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
    expect(backend.meCalls()).toBe(1);
    expect(hasText(mounted.container, 'Active Sessions')).toBe(true);
  });

  it('a 500 on revoke shows the fixed server-error copy, never raw server text', async () => {
    const path = '/api/v1/me/sessions/bbbb2222bbbb2222';
    const { backend, mounted } = await openSecurity({
      routes: { [`DELETE ${path}`]: () => errorResponse(500, 'JDBC detail leak', path) },
    });
    await clickButton(mounted.container, 'Revoke');
    await clickButton(mounted.container.querySelector('[role="dialog"]') as HTMLElement, 'Revoke session');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);
    expect(toastText(mounted.container)).toContain('The server could not complete the request.');
    expect(hasText(mounted.container, 'JDBC detail leak')).toBe(false);
  });
});
