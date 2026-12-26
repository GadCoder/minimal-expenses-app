import { createContext, type ReactNode, use, useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { ApiError } from '../../api/client';
import { checkSession, createSession, deleteSession } from '../../api/session';
import { deleteToken, readToken, writeToken } from './tokenStorage';

type SessionStatus = 'loading' | 'unreachable' | 'signedOut' | 'signedIn';

type SessionContextValue = {
  status: SessionStatus;
  retry: () => void;
  signIn: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

const isWeb = Platform.OS === 'web';
const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const token = useRef<string | undefined>(undefined);
  // Changes with every new or ended session, so late responses from older ones are ignored.
  const generation = useRef(0);

  const restore = useCallback(async () => {
    const current = ++generation.current;
    const isCurrent = () => current === generation.current;
    setStatus('loading');

    if (isWeb) {
      try {
        await checkSession();
        if (isCurrent()) setStatus('signedIn');
      } catch (error) {
        if (isCurrent()) setStatus(isUnauthorized(error) ? 'signedOut' : 'unreachable');
      }
      return;
    }

    // An unreadable token leads to sign-in, which replaces it.
    const saved = await readToken().catch(() => null);
    if (!isCurrent()) return;
    if (!saved) {
      setStatus('signedOut');
      return;
    }
    // Open right away, also offline, and verify in the background.
    token.current = saved;
    setStatus('signedIn');
    try {
      await checkSession(saved);
    } catch (error) {
      // Only the API can end the session. Network and server failures keep it.
      if (!isCurrent() || !isUnauthorized(error)) return;
      generation.current += 1;
      token.current = undefined;
      await deleteToken().catch(() => {});
      setStatus('signedOut');
    }
  }, []);

  useEffect(() => {
    void restore();
  }, [restore]);

  const signIn = useCallback(async (password: string) => {
    const session = await createSession({ password, client: isWeb ? 'web' : 'android' });
    generation.current += 1;
    if (!isWeb) {
      if (!session.token) throw new ApiError(null);
      await writeToken(session.token);
      token.current = session.token;
    }
    setStatus('signedIn');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await deleteSession(token.current);
    } catch (error) {
      // Only the API can clear the web cookie. Android always forgets its token.
      if (isWeb && !isUnauthorized(error)) throw error;
    }
    generation.current += 1;
    token.current = undefined;
    await deleteToken();
    setStatus('signedOut');
  }, []);

  return <SessionContext value={{ status, retry: restore, signIn, signOut }}>{children}</SessionContext>;
}

export function useSession(): SessionContextValue {
  const session = use(SessionContext);
  if (!session) throw new Error('useSession requires a SessionProvider.');
  return session;
}
