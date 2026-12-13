import type { AuthResponse, UserDto } from '../api/types';

/*
 * Holds the signed-in session (token + user) and mirrors it to localStorage.
 * It is a plain module (no React) so that api/http.ts can read the token for every request.
 */

const STORAGE_KEY = 'refactoriq.session';

export interface Session {
  token: string;
  expiresAtUtc: string;
  user: UserDto;
}

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<Session>;
  return (
    typeof candidate.token === 'string' &&
    typeof candidate.expiresAtUtc === 'string' &&
    typeof candidate.user === 'object' &&
    candidate.user !== null &&
    typeof candidate.user.userName === 'string' &&
    typeof candidate.user.role === 'string'
  );
}

function isExpired(session: Session): boolean {
  const expiresAt = Date.parse(session.expiresAtUtc);
  return Number.isNaN(expiresAt) || expiresAt <= Date.now();
}

function readStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (isSession(parsed) && !isExpired(parsed)) {
      return parsed;
    }
  } catch {
    // Unreadable or corrupted storage is treated as "not signed in".
  }
  removeStoredSession();
  return null;
}

function removeStoredSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable (private mode); the in-memory session still works.
  }
}

let currentSession: Session | null = readStoredSession();

export function getSession(): Session | null {
  return currentSession;
}

export function setSession(session: Session | null): void {
  currentSession = session;
  if (session === null) {
    removeStoredSession();
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // See removeStoredSession.
  }
}

export function toSession(response: AuthResponse): Session {
  return { token: response.token, expiresAtUtc: response.expiresAtUtc, user: response.user };
}
