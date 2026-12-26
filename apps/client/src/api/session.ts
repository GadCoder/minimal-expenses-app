import type { SignInRequest, SignInResponse } from '@expenses/contracts';

import { ApiError, apiRequest } from './client';

// A successful status with another body, such as an HTML page, is not a session.
function assertSession(value: unknown): asserts value is SignInResponse {
  if (typeof (value as SignInResponse | undefined)?.expiresAt !== 'string') {
    throw new ApiError(null);
  }
}

export async function createSession(body: SignInRequest): Promise<SignInResponse> {
  const response = await apiRequest('/session', { method: 'POST', body });
  assertSession(response);
  return response;
}

export async function checkSession(token?: string): Promise<void> {
  assertSession(await apiRequest('/session', { token }));
}

export async function deleteSession(token?: string): Promise<void> {
  await apiRequest('/session', { method: 'DELETE', token });
}
