// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  cleanup,
  clickButton,
  field,
  findButton,
  hasText,
  jsonResponse,
  renderApp,
  settle,
  sleep,
  textOf,
  typeInto,
  waitFor,
  openAccountMenu,
} from '../security/helpers';
import {
  CURRENT_PASSWORD,
  NEW_PASSWORD,
  alertTexts,
  errorResponse,
  installMeBackend,
  jsonBody,
  toastText,
  type MeBackendOptions,
} from './meBackend';

afterEach(async () => {
  await cleanup();
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});
beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=csrf-token-123; path=/';
});

const PATH = '/api/v1/me/password/change';
const SUBMIT = 'Change password';
const submitButton = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === SUBMIT || b.textContent?.trim() === 'Changing...') as HTMLButtonElement;

async function openSecurity(options: MeBackendOptions = {}) {
  const fake = installMeBackend(options);
  const mounted = await renderApp('/settings?section=security');
  await waitFor(() => hasText(mounted.container, 'Recent security activity') && mounted.container.querySelector('tbody'), 'security section');
  await settle(fake.backend);
  return { ...fake, mounted };
}

async function fill(container: HTMLElement, current: string, next: string, confirm: string = next) {
  await typeInto(field(container, 'Current password'), current);
  await typeInto(field(container, 'New password'), next);
  await typeInto(field(container, 'Confirm new password'), confirm);
}

const fieldErrors = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('span.field-error')).map((el) => el.textContent ?? '');

describe('Password form validation', () => {
  it('keeps submit disabled and shows no errors on an untouched form', async () => {
    const { mounted } = await openSecurity();
    expect(submitButton(mounted.container).disabled).toBe(true);
    expect(fieldErrors(mounted.container)).toEqual([]);
  });

  it.each([
    ['too short', 'abc123', 'Password must be 8-128 characters.'],
    ['no digit', 'onlyletters', 'Password must contain a letter and a digit.'],
    ['no letter', '12345678', 'Password must contain a letter and a digit.'],
    ['over 128 chars', `a1${'x'.repeat(127)}`, 'Password must be 8-128 characters.'],
    ['same as current', CURRENT_PASSWORD, 'New password must be different from the current password.'],
  ])('rejects a new password that is %s and stays disabled', async (_name, next, message) => {
    const { backend, mounted } = await openSecurity();
    await fill(mounted.container, CURRENT_PASSWORD, next);
    expect(fieldErrors(mounted.container)).toContain(message);
    expect(submitButton(mounted.container).disabled).toBe(true);
    mounted.container.querySelectorAll('form')[0]?.requestSubmit();
    await settle(backend);
    expect(backend.find(PATH)).toEqual([]);
  });

  it('accepts the boundaries: exactly 8 and exactly 128 characters', async () => {
    const { mounted } = await openSecurity();
    await fill(mounted.container, CURRENT_PASSWORD, 'abcdefg1');
    expect(submitButton(mounted.container).disabled).toBe(false);
    const max = `a1${'x'.repeat(126)}`;
    expect(max).toHaveLength(128);
    await fill(mounted.container, CURRENT_PASSWORD, max);
    expect(submitButton(mounted.container).disabled).toBe(false);
  });

  it('flags a mismatching confirmation and a missing current password', async () => {
    const { mounted } = await openSecurity();
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD, 'Different789');
    expect(fieldErrors(mounted.container)).toContain('Password confirmation does not match.');
    expect(submitButton(mounted.container).disabled).toBe(true);
    await fill(mounted.container, '', NEW_PASSWORD);
    expect(submitButton(mounted.container).disabled).toBe(true);
  });

  it('enables submit only when every rule holds', async () => {
    const { mounted } = await openSecurity();
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    expect(fieldErrors(mounted.container)).toEqual([]);
    expect(submitButton(mounted.container).disabled).toBe(false);
  });
});

describe('Password change: success', () => {
  it('POSTs the three fields, clears the form, shows a success note and refreshes sessions and activity', async () => {
    const { backend, state, mounted } = await openSecurity();
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => toastText(mounted.container), 'success toast');
    await settle(backend);

    const posts = backend.find(PATH, 'POST');
    expect(posts).toHaveLength(1);
    expect(jsonBody(posts[0])).toEqual({
      currentPassword: CURRENT_PASSWORD,
      newPassword: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    expect(state.password).toBe(NEW_PASSWORD);
    // Passwords never travel in a URL.
    expect(backend.requests.some((r) => r.search.includes(NEW_PASSWORD) || r.pathname.includes(NEW_PASSWORD))).toBe(false);

    expect(field(mounted.container, 'Current password').value).toBe('');
    expect(field(mounted.container, 'New password').value).toBe('');
    expect(field(mounted.container, 'Confirm new password').value).toBe('');
    expect(submitButton(mounted.container).disabled).toBe(true);
    const note = mounted.container.querySelector('p[role="status"]');
    expect(note?.textContent).toBe('Password changed. Your other sessions were signed out.');
    expect(toastText(mounted.container)).toContain('Password changed.');
    expect(fieldErrors(mounted.container)).toEqual([]);

    // Other sessions were revoked server-side: the list and the activity log are re-read.
    expect(backend.find('/api/v1/me/sessions', 'GET')).toHaveLength(2);
    expect(backend.find('/api/v1/me/security-activity', 'GET')).toHaveLength(2);
    // The caller stays signed in on /settings.
    expect(mounted.location().pathname).toBe('/settings');
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
  });

  it('the success note disappears as soon as the user starts typing again', async () => {
    const { mounted } = await openSecurity();
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => mounted.container.querySelector('p[role="status"]'), 'success note');
    await typeInto(field(mounted.container, 'Current password'), 'x');
    expect(mounted.container.querySelector('p[role="status"]')).toBeNull();
  });

  it('sends the CSRF header and same-origin credentials, and submits only once while in flight', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { backend, mounted } = await openSecurity({
      routes: {
        [`POST ${PATH}`]: async () => {
          await gate;
          return jsonResponse(204, undefined, PATH);
        },
      },
    });
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => findButton(mounted.container, 'Changing...'), 'pending state');
    expect(findButton(mounted.container, 'Changing...')?.disabled).toBe(true);
    mounted.container.querySelectorAll('form')[0]?.requestSubmit(); // Enter key while pending
    await sleep(20);
    expect(backend.find(PATH, 'POST')).toHaveLength(1);

    release?.();
    await waitFor(() => textOf(mounted.container, 'Password changed. Your other sessions were signed out.'), 'success note');
    const call = backend.fetchMock.mock.calls.find(([url]) => String(url).endsWith(PATH));
    const init = call?.[1] as RequestInit;
    expect(init.credentials).toBe('same-origin');
    expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('csrf-token-123');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });
});

describe('Password change: failures', () => {
  it('a 400 "Current password is incorrect." is a field error, not a sign-out', async () => {
    const { backend, mounted } = await openSecurity();
    await fill(mounted.container, 'WrongPass999', NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => fieldErrors(mounted.container).length > 0, 'field error');
    await settle(backend);

    expect(fieldErrors(mounted.container)).toEqual(['Current password is incorrect.']);
    const current = field(mounted.container, 'Current password');
    expect(current.getAttribute('aria-invalid')).toBe('true');
    expect(field(mounted.container, 'New password').getAttribute('aria-invalid')).toBeNull();
    expect(alertTexts(mounted.container)).toEqual([]); // not a generic banner
    expect(hasText(mounted.container, 'Password changed.')).toBe(false);

    // Still signed in, still on /settings, no session re-sync, no expiry copy.
    expect(mounted.location().pathname).toBe('/settings');
    expect(mounted.location().search).toBe('?section=security');
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
    expect(mounted.container.querySelector('.app-header')).not.toBeNull();
    expect(hasText(mounted.container, 'Your session has expired')).toBe(false);
    expect(backend.meCalls()).toBe(1);
  });

  it('after a wrong current password the session still works: the next request carries it and succeeds', async () => {
    const { backend, state, mounted } = await openSecurity();
    await fill(mounted.container, 'WrongPass999', NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => fieldErrors(mounted.container).length > 0, 'field error');

    // Editing the offending field clears its server error immediately.
    await typeInto(field(mounted.container, 'Current password'), CURRENT_PASSWORD);
    expect(fieldErrors(mounted.container)).toEqual([]);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => textOf(mounted.container, 'Password changed. Your other sessions were signed out.'), 'success note');
    await settle(backend);

    expect(state.password).toBe(NEW_PASSWORD);
    const posts = backend.fetchMock.mock.calls.filter(([url]) => String(url).endsWith(PATH));
    expect(posts).toHaveLength(2);
    for (const [, init] of posts) {
      expect((init as RequestInit).credentials).toBe('same-origin');
      expect(((init as RequestInit).headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('csrf-token-123');
    }
    expect(backend.meCalls()).toBe(1);
  });

  it('maps other field-specific 400 messages onto their fields', async () => {
    const cases: Array<[string, string]> = [
      ['Password must be 8-128 characters long.', 'New password'],
      ['Password confirmation does not match', 'Confirm new password'],
    ];
    for (const [message, label] of cases) {
      const { backend, mounted } = await openSecurity({
        routes: { [`POST ${PATH}`]: () => errorResponse(400, message, PATH) },
      });
      await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
      await clickButton(mounted.container, SUBMIT);
      await waitFor(() => fieldErrors(mounted.container).includes(message), `field error: ${message}`);
      expect(field(mounted.container, label).getAttribute('aria-invalid')).toBe('true');
      await settle(backend);
      await cleanup();
    }
  });

  // The client validates new != current before submitting, so this only shows when that check is
  // bypassed (race / other client), but the mapping is wrong: the backend's own wording
  // (MePasswordService: "New password must be different from the current password") contains the
  // phrase "current password", which fieldForServerMessage tests first.
  it('shows "New password must be different from the current password" on the New Password field', async () => {
    const message = 'New password must be different from the current password';
    const { mounted } = await openSecurity({
      routes: { [`POST ${PATH}`]: () => errorResponse(400, message, PATH) },
    });
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => fieldErrors(mounted.container).includes(message), 'field error');
    expect(field(mounted.container, 'New password').getAttribute('aria-invalid')).toBe('true');
    expect(field(mounted.container, 'Current password').getAttribute('aria-invalid')).toBeNull();
  });

  it('an unmapped 400 message is a form-level alert; the user stays signed in', async () => {
    const { mounted } = await openSecurity({
      routes: { [`POST ${PATH}`]: () => errorResponse(400, 'Something else is wrong.', PATH) },
    });
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => alertTexts(mounted.container).length > 0, 'alert');
    expect(alertTexts(mounted.container)).toEqual(['Something else is wrong.']);
    expect(fieldErrors(mounted.container)).toEqual([]);
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
  });

  it('a 429 shows the throttle message and keeps the user signed in', async () => {
    const message = 'Too many failed attempts. Try again later.';
    const { backend, mounted } = await openSecurity({
      routes: { [`POST ${PATH}`]: () => errorResponse(429, message, PATH) },
    });
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => alertTexts(mounted.container).length > 0, 'throttle alert');
    await settle(backend);
    expect(alertTexts(mounted.container)).toEqual([message]);
    expect(fieldErrors(mounted.container)).toEqual([]);
    expect(mounted.location().pathname).toBe('/settings');
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
    expect(backend.meCalls()).toBe(1);
    // The form is not wiped, so the user can retry later without retyping.
    expect(field(mounted.container, 'New password').value).toBe(NEW_PASSWORD);
  });

  it('a 429 without a body still produces a visible error rather than silence', async () => {
    const { mounted } = await openSecurity({
      routes: { [`POST ${PATH}`]: () => jsonResponse(429, undefined, PATH) },
    });
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => alertTexts(mounted.container).length > 0, 'alert');
    expect(alertTexts(mounted.container)[0].length).toBeGreaterThan(0);
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
  });

  it('a network failure shows an error without field errors, and does not sign the user out', async () => {
    const { backend, mounted } = await openSecurity({
      routes: {
        [`POST ${PATH}`]: () => {
          throw new TypeError('Failed to fetch');
        },
      },
    });
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => alertTexts(mounted.container).length > 0, 'network error alert');
    await settle(backend);
    expect(alertTexts(mounted.container)).toHaveLength(1);
    expect(fieldErrors(mounted.container)).toEqual([]);
    expect(hasText(mounted.container, 'Password changed.')).toBe(false);
    await openAccountMenu(mounted.container);
    await openAccountMenu(mounted.container);
    expect(findButton(mounted.container, 'Sign out')).not.toBeNull();
    expect(mounted.location().pathname).toBe('/settings');
    expect(submitButton(mounted.container).disabled).toBe(false); // retry is possible
  });

  it('a 500 shows fixed copy and never the raw server text', async () => {
    const { mounted } = await openSecurity({
      routes: { [`POST ${PATH}`]: () => errorResponse(500, 'org.postgresql.util.PSQLException: secret detail', PATH) },
    });
    await fill(mounted.container, CURRENT_PASSWORD, NEW_PASSWORD);
    await clickButton(mounted.container, SUBMIT);
    await waitFor(() => alertTexts(mounted.container).length > 0, 'alert');
    expect(alertTexts(mounted.container)).toEqual(['The server could not complete the request.']);
    expect(hasText(mounted.container, 'PSQLException')).toBe(false);
  });
});
