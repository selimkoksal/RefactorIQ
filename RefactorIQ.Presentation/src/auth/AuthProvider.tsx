import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import * as authApi from '../api/auth';
import { setUnauthorizedHandler } from '../api/http';
import type { AuthResponse, LoginRequest, RegisterRequest } from '../api/types';
import { useToast } from '../components/ui/Toast/ToastContext';
import { AuthContext, type AuthContextValue } from './AuthContext';
import { getSession, setSession, toSession, type Session } from './sessionStore';

interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Owns the signed-in session: keeps it in React state for rendering and in sessionStore
 * (memory + localStorage) for api/http.ts. Route guards are a convenience only —
 * the API checks the token and the role on every request.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [session, setSessionState] = useState<Session | null>(() => getSession());

  const applySession = useCallback((next: Session | null) => {
    setSession(next);
    setSessionState(next);
  }, []);

  const signIn = useCallback(
    (response: AuthResponse) => {
      applySession(toSession(response));
      return response.user;
    },
    [applySession],
  );

  const login = useCallback(
    async (request: LoginRequest) => signIn(await authApi.login(request)),
    [signIn],
  );

  const register = useCallback(
    async (request: RegisterRequest) => signIn(await authApi.register(request)),
    [signIn],
  );

  const logout = useCallback(() => applySession(null), [applySession]);

  // A 401 on a request that carried our token means the token expired or was revoked.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (getSession() !== null) {
        applySession(null);
        toast.warning(t('toast.sessionExpired'));
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [applySession, toast, t]);

  // On start, refresh the stored user from the API (the role may have changed since the last visit).
  useEffect(() => {
    const stored = getSession();
    if (stored === null) {
      return;
    }
    const controller = new AbortController();
    authApi
      .getCurrentUser(controller.signal)
      .then((user) => {
        if (getSession()?.token === stored.token) {
          applySession({ ...stored, user });
        }
      })
      .catch(() => {
        // 401 is handled by the unauthorized handler; for anything else keep the stored user.
      });
    return () => controller.abort();
  }, [applySession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      isAdmin: session?.user.role === 'Admin',
      login,
      register,
      logout,
    }),
    [session, login, register, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
