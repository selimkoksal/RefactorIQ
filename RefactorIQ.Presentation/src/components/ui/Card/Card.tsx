import { useId, type ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import styles from './Card.module.css';

export interface CardProps {
  /** Heading shown in the card header (rendered as <h2>). */
  title?: string;
  subtitle?: string;
  /** Buttons or filters placed at the right of the header. */
  actions?: ReactNode;
  /** Set to false when the content should touch the card edges (tables, editors). Default: true. */
  padded?: boolean;
  className?: string;
  testId?: string;
  children: ReactNode;
}

/** The standard content container: a bordered surface with an optional header. */
export function Card({ title, subtitle, actions, padded = true, className, testId, children }: CardProps) {
  const titleId = useId();
  const hasHeader = Boolean(title || actions);

  return (
    <section className={cx(styles.card, className)} aria-labelledby={title ? titleId : undefined} data-testid={testId}>
      {hasHeader && (
        <header className={styles.header}>
          <div className={styles.heading}>
            {title && (
              <h2 id={titleId} className={styles.title}>
                {title}
              </h2>
            )}
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </header>
      )}
      <div className={cx(styles.body, padded && styles.padded)}>{children}</div>
    </section>
  );
}
