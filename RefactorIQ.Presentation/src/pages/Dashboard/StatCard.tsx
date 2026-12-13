import type { ReactNode } from 'react';
import { formatNumber } from '../../utils/format';
import styles from './StatCard.module.css';

export interface StatCardProps {
  label: string;
  /** The number exactly as the API sent it. */
  value: number;
  /** A lucide-react icon element. */
  icon: ReactNode;
  testId: string;
}

/** One headline number of the dashboard. Must be rendered inside a <dl>. */
export function StatCard({ label, value, icon, testId }: StatCardProps) {
  return (
    <div className={styles.stat}>
      <dt className={styles.label}>
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
        {label}
      </dt>
      {/* data-value keeps the raw number available to tests; the text is formatted for the reader. */}
      <dd className={styles.value} data-testid={testId} data-value={value}>
        {formatNumber(value)}
      </dd>
    </div>
  );
}
