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

function resolveUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_ROOT}${path}`;
}

async function toApiError(response: Response): Promise<ApiError> {
  let details = '';
  try {
    details = await response.text();
  } catch {
    details = '';
  }
  const message =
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
  return new ApiError(message, response.status, details.slice(0, 1000));
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw await toApiError(response);
  return response.json() as Promise<T>;
}

export async function postJson<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await toApiError(response);
  return response.json() as Promise<T>;
}

export async function postNoBodyJson<T>(path: string): Promise<T> {
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw await toApiError(response);
  return response.json() as Promise<T>;
}

export async function postVoid(path: string): Promise<void> {
  const response = await fetch(resolveUrl(path), {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw await toApiError(response);
}

export async function deleteVoid(path: string): Promise<void> {
  const response = await fetch(resolveUrl(path), {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  if (!response.ok) throw await toApiError(response);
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
    body: form,
  });
  if (!response.ok) throw await toApiError(response);
  return response.json() as Promise<T>;
}
