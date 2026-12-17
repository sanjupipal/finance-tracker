// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { GuestRoute, ProtectedRoute } from '../src/components/auth/ProtectedRoute';
import { LoginPage } from '../src/features/auth/LoginPage';
import { RegisterPage } from '../src/features/auth/RegisterPage';
import { getJson, postJson, UNAUTHORIZED_EVENT } from '../src/services/http/client';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function jsonResponse(status: number, body: unknown, url = '/api/v1/x'): Response {
  const response = new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
  Object.defineProperty(response, 'url', { value: `http://localhost${url}` });
  return response;
}

function setCookie(value: string) {
  Object.defineProperty(document, 'cookie', { configurable: true, value: `XSRF-TOKEN=${value}` });
}

let mounted: { root: Root; container: HTMLElement } | null = null;

async function renderWithAuth(ui: React.ReactElement, path = '/') {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted = { root, container };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );
  });
  return container;
}

/** Waits until the predicate returns a truthy value, flushing React updates in between. */
async function waitFor<T>(read: () => T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 50; i += 1) {
    const value = read();
    if (value) return value;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  throw new Error('condition not met');
}

function textOf(container: HTMLElement, text: string): HTMLElement | null {
  return Array.from(container.querySelectorAll<HTMLElement>('*')).find((el) => el.childElementCount === 0 && el.textContent?.trim() === text) ?? null;
}

function field(container: HTMLElement, label: string): HTMLInputElement {
  const labels = Array.from(container.querySelectorAll('label'));
  const match = labels.find((el) => el.textContent?.trim() === label);
  const input = match?.parentElement?.querySelector('input');
  if (!input) throw new Error(`no input for ${label}`);
  return input as HTMLInputElement;
}

async function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function clickButton(container: HTMLElement, name: string) {
  const button = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === name);
  if (!button) throw new Error(`no button ${name}`);
  await act(async () => {
    button.click();
  });
}

afterEach(() => {
  if (mounted) {
    act(() => mounted!.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('HTTP client session handling', () => {
  it('sends the CSRF cookie as a header on state-changing requests only', async () => {
    setCookie('csrf-123');
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await getJson('/api/v1/transactions');
    await postJson('/api/v1/transactions', { a: 1 });

    const getHeaders = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    const postHeaders = fetchMock.mock.calls[1][1].headers as Record<string, string>;
    expect(getHeaders['X-XSRF-TOKEN']).toBeUndefined();
    expect(postHeaders['X-XSRF-TOKEN']).toBe('csrf-123');
    expect(fetchMock.mock.calls[0][1].credentials).toBe('same-origin');
  });

  it('never sends a stored API key or bearer token', async () => {
    window.sessionStorage.setItem('finance-tracker-api-token', 'legacy-secret');
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await getJson('/api/v1/dashboard');
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    expect(headers['X-Api-Key']).toBeUndefined();
    expect(headers.Authorization).toBeUndefined();
    window.sessionStorage.clear();
  });

  it('broadcasts an unauthorized event on 401 from non-auth endpoints', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(401, { message: 'x' }, '/api/v1/transactions')));
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    await expect(getJson('/api/v1/transactions')).rejects.toThrow();
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });

  it('does not broadcast on a failed login attempt', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(401, { message: 'bad' }, '/api/v1/auth/login')));
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    await expect(postJson('/api/v1/auth/login', {})).rejects.toThrow();
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });
});

describe('route protection', () => {
  it('shows a loading state, then redirects anonymous visitors to login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(401, { message: 'no' }, '/api/v1/auth/me')));
    const container = await renderWithAuth(
      <Routes>
        <Route path="/" element={<ProtectedRoute><div>secret dashboard</div></ProtectedRoute>} />
        <Route path="/login" element={<div>login screen</div>} />
      </Routes>,
    );
    await waitFor(() => textOf(container, 'login screen'));
    expect(container.textContent).not.toContain('secret dashboard');
  });

  it('renders protected content for a restored session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, { id: 'u1', name: 'A', email: 'a@x.test', role: 'USER' }, '/api/v1/auth/me')));
    const container = await renderWithAuth(
      <Routes>
        <Route path="/" element={<ProtectedRoute><div>secret dashboard</div></ProtectedRoute>} />
      </Routes>,
    );
    await waitFor(() => textOf(container, 'secret dashboard'));
  });

  it('shows the 403 page to USER on ADMIN-only routes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, { id: 'u1', name: 'A', email: 'a@x.test', role: 'USER' }, '/api/v1/auth/me')));
    const container = await renderWithAuth(
      <Routes>
        <Route path="/" element={<div>home</div>} />
        <Route path="/admin" element={<ProtectedRoute role="ADMIN"><div>admin console</div></ProtectedRoute>} />
      </Routes>,
      '/admin',
    );
    await waitFor(() => textOf(container, 'Access denied (403)'));
    expect(container.textContent).not.toContain('admin console');
  });

  it('keeps guest pages away from signed-in users', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, { id: 'u1', name: 'A', email: 'a@x.test', role: 'USER' }, '/api/v1/auth/me')));
    const container = await renderWithAuth(
      <Routes>
        <Route path="/" element={<div>home</div>} />
        <Route path="/login" element={<GuestRoute><div>login</div></GuestRoute>} />
      </Routes>,
      '/login',
    );
    await waitFor(() => textOf(container, 'home'));
  });
});

describe('LoginPage', () => {
  it('shows a generic message for invalid credentials and keeps the email', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(401, { message: 'no' }, '/api/v1/auth/me'))
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Invalid email or password' }, '/api/v1/auth/login')));
    const container = await renderWithAuth(<LoginPage />, '/login');

    await typeInto(field(container, 'Email'), 'alice@example.test');
    await typeInto(field(container, 'Password'), 'wrong-pass');
    await clickButton(container, 'Sign in');

    const alert = await waitFor(() => container.querySelector('[role="alert"]'));
    expect(alert.textContent).toBe('Invalid email or password.');
    expect(field(container, 'Email').value).toBe('alice@example.test');
  });
});

describe('RegisterPage', () => {
  it('validates password rules and confirmation before calling the API', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(401, { message: 'no' }, '/api/v1/auth/me'));
    vi.stubGlobal('fetch', fetchMock);
    const container = await renderWithAuth(<RegisterPage />, '/register');
    await waitFor(() => field(container, 'Name'));

    await typeInto(field(container, 'Name'), 'Alice');
    await typeInto(field(container, 'Email'), 'alice@example.test');
    await typeInto(field(container, 'Password'), 'short');
    await typeInto(field(container, 'Confirm password'), 'different');
    await clickButton(container, 'Create account');

    await waitFor(() => textOf(container, 'Password must be at least 8 characters.'));
    expect(textOf(container, 'Passwords do not match.')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
