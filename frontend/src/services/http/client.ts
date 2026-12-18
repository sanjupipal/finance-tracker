export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const API_ROOT = import.meta.env.VITE_API_BASE_URL || '';
const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_HEADER = 'X-XSRF-TOKEN';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Dispatched on window when an authenticated request is rejected with 401 (session expired or revoked). */
export const UNAUTHORIZED_EVENT = 'finance-tracker:unauthorized';

/**
 * Dispatched on window when a request is rejected with 403: the session is valid but the backend
 * denies this action. Distinct from 401 (which ends the session); the UI re-syncs the role and
 * tells the user, rather than signing them out.
 */
export const FORBIDDEN_EVENT = 'finance-tracker:forbidden';

export interface ForbiddenEventDetail {
  readonly method: string;
  /** Path only; query strings can carry financial filters and are never propagated. */
  readonly path: string;
}

/** Fixed copy for 403 so raw backend messages never reach the user. */
export const FORBIDDEN_MESSAGE = 'You do not have permission to perform this action.';

function resolveUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_ROOT}${path}`;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const cookie = part.trim();
    if (cookie.startsWith(prefix)) return decodeURIComponent(cookie.slice(prefix.length));
  }
  return null;
}

/** Session cookies travel automatically; state-changing requests echo the CSRF cookie in a header. */
function authHeaders(method: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (!SAFE_METHODS.has(method.toUpperCase())) {
    const token = readCookie(CSRF_COOKIE);
    if (token) headers[CSRF_HEADER] = token;
  }
  return headers;
}

function isAuthEndpoint(url: string): boolean {
  return /\/api\/v1\/auth\//.test(url);
}

function extractServerMessage(details: string): string | null {
  if (!details) return null;
  try {
    const parsed = JSON.parse(details) as Record<string, unknown>;
    if (parsed.error && typeof parsed.error === 'object' && !Array.isArray(parsed.error)) {
      const errObj = parsed.error as { details?: unknown[] };
      if (Array.isArray(errObj.details) && errObj.details.length) {
        return errObj.details.slice(0, 3).map((d) => String(d)).join('; ');
      }
    }
    if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error.trim();
    if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message.trim();
    if (parsed.errors && typeof parsed.errors === 'object') {
      const vals = Array.isArray(parsed.errors)
        ? parsed.errors.map((e) => String(e))
        : Object.entries(parsed.errors as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`);
      if (vals.length) return vals.slice(0, 3).join('; ');
    }
  } catch {
    return null;
  }
  return null;
}

async function unwrapResponse<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json();
  if (
    payload
    && typeof payload === 'object'
    && !Array.isArray(payload)
    && 'success' in payload
    && 'data' in payload
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

function responsePath(response: Response): string {
  try {
    return new URL(response.url, 'http://localhost').pathname;
  } catch {
    return '';
  }
}

async function toApiError(response: Response, method: string): Promise<ApiError> {
  if (response.status === 401 && !isAuthEndpoint(response.url) && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  if (response.status === 403 && typeof window !== 'undefined') {
    const detail: ForbiddenEventDetail = { method: method.toUpperCase(), path: responsePath(response) };
    window.dispatchEvent(new CustomEvent<ForbiddenEventDetail>(FORBIDDEN_EVENT, { detail }));
    return new ApiError(FORBIDDEN_MESSAGE, 403);
  }
  let details = '';
  try {
    details = await response.text();
  } catch {
    details = '';
  }
  const serverMsg = response.status < 500 ? extractServerMessage(details) : null;
  const fallback =
    response.status === 400
      ? 'The request is invalid. Please check the entered values.'
      : response.status === 401
        ? 'Authentication is required.'
        : response.status === 403
          ? 'You do not have permission to perform this action.'
          : response.status === 404
            ? 'The requested resource was not found.'
            : response.status === 409
              ? 'The operation conflicts with existing data.'
              : response.status >= 500
                ? 'The server could not complete the request.'
                : 'The request could not be completed.';
  return new ApiError((serverMsg || fallback).slice(0, 280), response.status, details.slice(0, 1000));
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    credentials: 'same-origin',
    headers: authHeaders('GET', { Accept: 'application/json' }),
  });
  if (!response.ok) throw await toApiError(response, 'GET');
  return unwrapResponse<T>(response);
}

export async function postJson<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders('POST', { 'Content-Type': 'application/json', Accept: 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await toApiError(response, 'POST');
  return unwrapResponse<T>(response);
}

export async function patchJson<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: authHeaders('PATCH', { 'Content-Type': 'application/json', Accept: 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await toApiError(response, 'PATCH');
  return unwrapResponse<T>(response);
}

export async function putJson<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    method: 'PUT',
    credentials: 'same-origin',
    headers: authHeaders('PUT', { 'Content-Type': 'application/json', Accept: 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await toApiError(response, 'PUT');
  return unwrapResponse<T>(response);
}

export async function postNoBodyJson<T>(path: string): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders('POST', { Accept: 'application/json' }),
  });
  if (!response.ok) throw await toApiError(response, 'POST');
  return unwrapResponse<T>(response);
}

export async function postVoid(path: string): Promise<void> {
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders('POST', { Accept: 'application/json' }),
  });
  if (!response.ok) throw await toApiError(response, 'POST');
}

/** POST a JSON body to an endpoint that answers 204 / no body (e.g. password change). */
export async function postJsonVoid(path: string, payload: unknown): Promise<void> {
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders('POST', { 'Content-Type': 'application/json', Accept: 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await toApiError(response, 'POST');
}

export async function deleteVoid(path: string): Promise<void> {
  const response = await fetch(resolveUrl(path), {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: authHeaders('DELETE'),
  });
  if (!response.ok) throw await toApiError(response, 'DELETE');
}

export async function postForm<T>(
  path: string,
  values: Record<string, string | Blob | undefined>,
): Promise<T> {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) form.append(key, value);
  }
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders('POST'),
    body: form,
  });
  if (!response.ok) throw await toApiError(response, 'POST');
  return unwrapResponse<T>(response);
}
