import type { Location } from 'react-router';
import { paths } from '../app/paths';

/** Router state attached by ProtectedRoute so the user returns to the page they asked for. */
export interface RedirectState {
  from: string;
}

export function redirectStateFor(location: Location): RedirectState {
  return { from: `${location.pathname}${location.search}` };
}

/** Where to go after signing in: the remembered in-app path, or the dashboard. */
export function redirectTarget(state: unknown): string {
  const from = (state as Partial<RedirectState> | null)?.from;
  const isInAppPath = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//');
  return isInAppPath ? from : paths.dashboard;
}
