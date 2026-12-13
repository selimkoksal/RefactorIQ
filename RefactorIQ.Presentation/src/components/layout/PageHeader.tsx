import type { ReactNode } from 'react';
import { testIds } from '../../app/testIds';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import styles from './PageHeader.module.css';

export interface PageHeaderProps {
  /** Translated page title: rendered as the page's <h1> and used for the browser tab title. */
  title: string;
  description?: string;
  /** Page-level buttons, right-aligned. */
  actions?: ReactNode;
}

/** First element of every page. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  useDocumentTitle(title);

  return (
    <header className={styles.header}>
      <div className={styles.heading}>
        <h1 className={styles.title} data-testid={testIds.layout.pageTitle}>
          {title}
        </h1>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
