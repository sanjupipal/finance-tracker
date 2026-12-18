// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  cleanup,
  clickButton,
  field,
  findButton,
  hasText,
  renderApp,
  settle,
  textOf,
  typeInto,
  waitFor,
} from '../security/helpers';
import { errorResponse, installMeBackend, jsonBody, toastText, toastType } from './meBackend';

afterEach(cleanup);

async function openProfile(role: 'USER' | 'ADMIN' = 'USER') {
  const fake = installMeBackend({ role });
  const mounted = await renderApp('/settings?section=profile');
  await waitFor(() => hasText(mounted.container, 'Display Name'), 'profile form');
  await settle(fake.backend);
  return { ...fake, mounted };
}

describe('Profile section', () => {
  it('loads the profile from GET /me/profile and shows the read-only identity fields', async () => {
    const { backend, mounted } = await openProfile();
    expect(backend.find('/api/v1/me/profile', 'GET')).toHaveLength(1);
    expect(field(mounted.container, 'Display Name').value).toBe('Uma User');
    const email = field(mounted.container, 'Email Address');
    expect(email.value).toBe('uma@example.test');
    expect(email.readOnly).toBe(true);
    expect(email.getAttribute('aria-readonly')).toBe('true');
    expect(field(mounted.container, 'Role').value).toBe('Member');
    expect(field(mounted.container, 'Role').readOnly).toBe(true);
    expect(field(mounted.container, 'Status').value).toBe('Active');
  });

  it('explains why the email cannot be edited', async () => {
    const { mounted } = await openProfile();
    const help = mounted.container.querySelector('#profile-email-help');
    expect(help?.textContent).toBe("Email changes require verification and aren't supported yet");
    expect(field(mounted.container, 'Email Address').getAttribute('aria-describedby')).toBe('profile-email-help');
  });

  it('shows the ADMIN their own profile with the Administrator label', async () => {
    const { mounted } = await openProfile('ADMIN');
    expect(field(mounted.container, 'Display Name').value).toBe('Adam Admin');
    expect(field(mounted.container, 'Role').value).toBe('Administrator');
  });

  it('keeps Save disabled until the name actually changes', async () => {
    const { mounted } = await openProfile();
    expect(findButton(mounted.container, 'Save Profile')?.disabled).toBe(true);
    expect(findButton(mounted.container, 'Cancel')).toBeNull();
    await typeInto(field(mounted.container, 'Display Name'), 'Uma Renamed');
    expect(findButton(mounted.container, 'Save Profile')?.disabled).toBe(false);
    // Typing the saved value back (even with padding) is not a change.
    await typeInto(field(mounted.container, 'Display Name'), '  Uma User  ');
    expect(findButton(mounted.container, 'Save Profile')?.disabled).toBe(true);
  });

  it('sends PATCH /me/profile with exactly {name} (trimmed) and shows a success toast', async () => {
    const { backend, state, mounted } = await openProfile();
    await typeInto(field(mounted.container, 'Display Name'), '  Uma Renamed  ');
    await clickButton(mounted.container, 'Save Profile');
    await waitFor(() => toastText(mounted.container), 'toast');
    await settle(backend);

    const patches = backend.find('/api/v1/me/profile', 'PATCH');
    expect(patches).toHaveLength(1);
    expect(jsonBody(patches[0])).toEqual({ name: 'Uma Renamed' });
    expect(Object.keys(jsonBody(patches[0]) as object)).toEqual(['name']); // no id / email / role / status
    expect(state.profile.name).toBe('Uma Renamed');
    expect(toastText(mounted.container)).toContain('Profile updated.');
    expect(toastType(mounted.container)).toBe('success');
    expect(field(mounted.container, 'Display Name').value).toBe('Uma Renamed');
    expect(findButton(mounted.container, 'Save Profile')?.disabled).toBe(true);
    // The session identity is re-synced so the app shell stays consistent with the server.
    expect(backend.meCalls()).toBe(2);
  });

  it('Cancel reverts the field to the saved name and sends nothing', async () => {
    const { backend, mounted } = await openProfile();
    await typeInto(field(mounted.container, 'Display Name'), 'Throwaway');
    await clickButton(mounted.container, 'Cancel');
    expect(field(mounted.container, 'Display Name').value).toBe('Uma User');
    expect(findButton(mounted.container, 'Cancel')).toBeNull();
    await settle(backend);
    expect(backend.find('/api/v1/me/profile', 'PATCH')).toEqual([]);
  });

  it('an empty or whitespace-only name shows a validation error and cannot be saved', async () => {
    const { backend, mounted } = await openProfile();
    for (const value of ['', '    ']) {
      await typeInto(field(mounted.container, 'Display Name'), value);
      expect(textOf(mounted.container, 'Name is required.')).not.toBeNull();
      expect(findButton(mounted.container, 'Save Profile')?.disabled).toBe(true);
      expect(field(mounted.container, 'Display Name').getAttribute('aria-invalid')).toBe('true');
    }
    // Pressing Enter (form submit) must not bypass the disabled button.
    mounted.container.querySelector('form')?.requestSubmit();
    await settle(backend);
    expect(backend.find('/api/v1/me/profile', 'PATCH')).toEqual([]);
  });

  it('a name over 100 characters is rejected; exactly 100 is accepted', async () => {
    const { backend, state, mounted } = await openProfile();
    await typeInto(field(mounted.container, 'Display Name'), 'x'.repeat(101));
    expect(textOf(mounted.container, 'Name must be at most 100 characters.')).not.toBeNull();
    expect(findButton(mounted.container, 'Save Profile')?.disabled).toBe(true);

    await typeInto(field(mounted.container, 'Display Name'), 'y'.repeat(100));
    expect(hasText(mounted.container, 'Name must be at most 100 characters.')).toBe(false);
    expect(findButton(mounted.container, 'Save Profile')?.disabled).toBe(false);
    await clickButton(mounted.container, 'Save Profile');
    await settle(backend);
    expect(state.profile.name).toBe('y'.repeat(100));
    expect(backend.find('/api/v1/me/profile', 'PATCH')).toHaveLength(1);
  });

  it('a server-side rejection keeps the edited value and shows an error toast', async () => {
    const { backend, mounted } = await openProfile();
    backend.setRoute('PATCH /api/v1/me/profile', () =>
      errorResponse(400, 'Name is not allowed.', '/api/v1/me/profile'),
    );
    await typeInto(field(mounted.container, 'Display Name'), 'Bad Name');
    await clickButton(mounted.container, 'Save Profile');
    await waitFor(() => toastText(mounted.container), 'error toast');
    expect(toastType(mounted.container)).toBe('error');
    expect(toastText(mounted.container)).toContain('Name is not allowed.');
    expect(field(mounted.container, 'Display Name').value).toBe('Bad Name');
    expect(backend.meCalls()).toBe(1); // a failed save does not re-sync the session
  });
});
