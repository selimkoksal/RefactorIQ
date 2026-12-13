import { cx } from '../../utils/cx';
import { formatNumber } from '../../utils/format';
import styles from './BarList.module.css';

export type BarTone = 'accent' | 'neutral' | 'info' | 'low' | 'medium' | 'high';

export interface BarListItem {
  key: string;
  /** Translated name shown before the bar. */
  label: string;
  /** Optional technical id shown in monospace before the label (e.g. a rule id). */
  code?: string;
  count: number;
  /** Bar colour. Default: accent. */
  tone?: BarTone;
  testId?: string;
}

export interface BarListProps {
  items: ReadonlyArray<BarListItem>;
  testId?: string;
}

/**
 * A distribution as a plain list: label, bar, count. The bar is decorative —
 * the label and the count carry the information, so the list reads fine without it.
 */
export function BarList({ items, testId }: BarListProps) {
  // Bars are scaled to the largest count; 1 avoids dividing by zero when every count is 0.
  const largest = Math.max(1, ...items.map((item) => item.count));

  return (
    <ul className={styles.list} data-testid={testId}>
      {items.map((item) => (
        <li key={item.key} className={styles.item} data-testid={item.testId} data-count={item.count}>
          <span className={styles.label}>
            {item.code && <code className={styles.code}>{item.code}</code>}
            <span>{item.label}</span>
          </span>
          <span className={styles.track} aria-hidden="true">
            <span
              className={cx(styles.fill, styles[item.tone ?? 'accent'])}
              style={{ width: `${(item.count / largest) * 100}%` }}
            />
          </span>
          <span className={styles.count}>{formatNumber(item.count)}</span>
        </li>
      ))}
    </ul>
  );
}
