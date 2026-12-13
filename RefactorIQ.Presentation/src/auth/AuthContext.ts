import { createContext, useContext } from 'react';
import type { LoginRequest, RegisterRequest, UserDto } from '../api/types';

export interface AuthContextValue {
  /** The signed-in user, or null. */
  user: UserDto | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** Calls POST /api/auth/login and stores the session. Rejects with ApiError (401 auth.invalid_credentials). */
  login: (request: LoginRequest) => Promise<UserDto>;
  /** Calls POST /api/auth/register; the new user is signed in immediately. Rejects with ApiError (409). */
  register: (request: RegisterRequest) => Promise<UserDto>;
  /** Forgets the session; ProtectedRoute then redirects to /login. */
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return context;
}
