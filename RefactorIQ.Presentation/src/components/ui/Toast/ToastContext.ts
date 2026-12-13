import { createContext, useContext } from 'react';

export type ToastKind = 'success' | 'info' | 'warning' | 'error';

export interface ToastApi {
  success: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
  error: (message: string) => void;
  /**
   * Shows the translated message of a caught error (errors:<code>).
   * Ignores aborted requests and 401s that already ended the session.
   */
  apiError: (error: unknown) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

/** The object returned is stable, so it is safe in dependency lists. */
export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (context === null) {
    throw new Error('useToast must be used inside <ToastProvider>.');
  }
  return context;
}
