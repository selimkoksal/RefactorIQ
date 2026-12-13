import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { testIds } from '../../../app/testIds';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  title: string;
  description?: string;
  /** A lucide-react icon element. Default: an inbox. */
  icon?: ReactNode;
  /** Usually a Button or LinkButton that leads to the next step. */
  action?: ReactNode;
  testId?: string;
}

/** Shown where a list or page has nothing to display yet. */
export function EmptyState({ title, description, icon, action, testId = testIds.ui.emptyState }: EmptyStateProps) {
  return (
    <div className={styles.state} data-testid={testId}>
      <span className={styles.icon} aria-hidden="true">
        {icon ?? <Inbox />}
      </span>
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
