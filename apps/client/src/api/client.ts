import { Platform } from 'react-native';

import { apiBaseUrl } from './baseUrl';

const TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  constructor(
    /** Null when there was no usable response. */
    readonly status: number | null,
    readonly retryAfterSeconds?: number,
    /** What kind of category has the name, for a 409 from a category route. */
    readonly conflict?: 'active' | 'deleted',
  ) {
    super(status === null ? 'No response from the API' : `API responded with ${status}`);
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string;
};

export async function apiRequest(path: string, { method = 'GET', body, token }: RequestOptions = {}): Promise<unknown> {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${apiBaseUrl()}/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      // Android authenticates only with the bearer token.
      credentials: Platform.OS === 'web' ? 'same-origin' : 'omit',
      signal: abort.signal,
    });
    if (!response.ok) {
      const retryAfter = Number(response.headers.get('Retry-After'));
      const body = response.status === 409 ? await response.json().catch(() => undefined) : undefined;
      throw new ApiError(response.status, retryAfter > 0 ? retryAfter : undefined, body?.conflict);
    }
    return response.status === 204 ? undefined : await response.json();
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(null);
  } finally {
    clearTimeout(timeout);
  }
}
