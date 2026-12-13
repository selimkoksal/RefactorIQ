import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isAbortError, isApiError } from '../../../api/http';
import { testIds } from '../../../app/testIds';
import { useLabels } from '../../../i18n/useLabels';
import { cx } from '../../../utils/cx';
import styles from './Toast.module.css';
import { ToastContext, type ToastApi, type ToastKind } from './ToastContext';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

const MAX_VISIBLE = 4;
const DURATION_MS: Record<ToastKind, number> = { success: 5000, info: 5000, warning: 8000, error: 10000 };

const ICONS: Record<ToastKind, ReactNode> = {
  success: <CircleCheck />,
  info: <Info />,
  warning: <TriangleAlert />,
  error: <CircleAlert />,
};

interface ToastViewProps {
  toast: ToastItem;
  onDismiss: (id: number) => void;
}

function ToastView({ toast, onDismiss }: ToastViewProps) {
  const { t } = useTranslation();

  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), DURATION_MS[toast.kind]);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.kind, onDismiss]);

  return (
    <div
      className={cx(styles.toast, styles[toast.kind])}
      role={toast.kind === 'error' ? 'alert' : 'status'}
      data-testid={testIds.ui.toast(toast.kind)}
    >
      <span className={styles.icon} aria-hidden="true">
        {ICONS[toast.kind]}
      </span>
      <p className={styles.message}>{toast.message}</p>
      <button
        type="button"
        className={styles.dismiss}
        aria-label={t('actions.dismiss')}
        onClick={() => onDismiss(toast.id)}
        data-testid={testIds.ui.toastDismiss}
      >
        <X aria-hidden="true" />
      </button>
    </div>
  );
}

interface ToastProviderProps {
  children: ReactNode;
}

/** Keeps the list of visible notifications and renders them in the bottom-right corner. */
export function ToastProvider({ children }: ToastProviderProps) {
  const { t } = useTranslation();
  const labels = useLabels();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  // apiError must translate with the current language without changing the identity of the API object.
  const labelsRef = useRef(labels);

  useEffect(() => {
    labelsRef.current = labels;
  }, [labels]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const api = useMemo<ToastApi>(() => {
    const show = (kind: ToastKind, message: string) => {
      const id = nextId.current++;
      setToasts((current) => [...current, { id, kind, message }].slice(-MAX_VISIBLE));
    };
    return {
      success: (message) => show('success', message),
      info: (message) => show('info', message),
      warning: (message) => show('warning', message),
      error: (message) => show('error', message),
      apiError: (error) => {
        // Cancelled requests are not errors, and an expired session already has its own toast.
        const alreadyHandled = isAbortError(error) || (isApiError(error) && error.sessionEnded);
        if (!alreadyHandled) {
          show('error', labelsRef.current.errorMessage(error));
        }
      },
    };
  }, []);

  return (
    <ToastContext value={api}>
      {children}
      <div className={styles.region} role="region" aria-label={t('toast.regionLabel')} data-testid={testIds.ui.toastRegion}>
        {toasts.map((toast) => (
          <ToastView key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext>
  );
}
