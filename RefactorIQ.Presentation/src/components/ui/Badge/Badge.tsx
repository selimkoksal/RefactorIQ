import type { ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import styles from './Badge.module.css';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'low' | 'medium' | 'high';

export interface BadgeProps {
  /** Colour meaning. Default: neutral. The text must carry the meaning too — never colour alone. */
  tone?: BadgeTone;
  /** Shows a small dot before the text. */
  dot?: boolean;
  title?: string;
  className?: string;
  testId?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', dot = false, title, className, testId, children }: BadgeProps) {
  return (
    <span className={cx(styles.badge, styles[tone], className)} title={title} data-testid={testId}>
      {dot && <span className={styles.dot} aria-hidden="true" />}
      {children}
    </span>
  );
}
