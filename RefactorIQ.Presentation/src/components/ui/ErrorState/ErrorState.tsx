import { CircleAlert, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isApiError } from '../../../api/http';
import { testIds } from '../../../app/testIds';
import { useLabels } from '../../../i18n/useLabels';
import { cx } from '../../../utils/cx';
import { Button } from '../Button/Button';
import styles from '../EmptyState/EmptyState.module.css';

export interface ErrorStateProps {
  /** Anything caught from an API call; translated through errors:<code>. */
  error?: unknown;
  /** Overrides the message derived from `error`. */
  message?: string;
  /** Default: "Something went wrong". */
  title?: string;
  /** When given, a "Try again" button calls it (usually useAsync's reload). */
  onRetry?: () => void;
  testId?: string;
}

/** Shown where loading data failed. */
export function ErrorState({ error, message, title, onRetry, testId = testIds.ui.errorState }: ErrorStateProps) {
  const { t } = useTranslation();
  const { errorMessage } = useLabels();
  const traceId = isApiError(error) ? error.traceId : undefined;

  return (
    <div className={styles.state} role="alert" data-testid={testId}>
      <span className={cx(styles.icon, styles.danger)} aria-hidden="true">
        <CircleAlert />
      </span>
      <p className={styles.title}>{title ?? t('states.errorTitle')}</p>
      <p className={styles.description}>{message ?? errorMessage(error)}</p>
      {traceId && <p className={styles.meta}>{t('states.traceId', { traceId })}</p>}
      {onRetry && (
        <div className={styles.action}>
          <Button icon={<RefreshCw />} onClick={onRetry} testId={testIds.ui.errorRetry}>
            {t('actions.retry')}
          </Button>
        </div>
      )}
    </div>
  );
}
