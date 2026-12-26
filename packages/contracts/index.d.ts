export type HealthResponse =
  | { status: 'ok' }
  | { status: 'unavailable' };

export type SessionClient = 'web' | 'android';

export type SignInRequest = {
  password: string;
  client: SessionClient;
};

export type SessionResponse = {
  expiresAt: string;
};

export type SignInResponse = SessionResponse & {
  /** Only sent to Android. The web app receives the token in an HttpOnly cookie. */
  token?: string;
};

export type ErrorResponse = {
  message: string;
};
