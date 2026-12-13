import { LoaderCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../../app/testIds';
import { cx } from '../../../utils/cx';
import styles from './Spinner.module.css';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  /** Announced to screen readers (and shown under the spinner when `block` is set). Default: "Loading…". */
  label?: string;
  /** Centres the spinner in a block with its label — the loading state of a card or page. */
  block?: boolean;
  /** Purely visual: hidden from assistive technology (e.g. inside a button that already has text). */
  decorative?: boolean;
  testId?: string;
}

export function Spinner({ size = 'md', label, block = false, decorative = false, testId = testIds.ui.spinner }: SpinnerProps) {
  const { t } = useTranslation();
  const text = label ?? t('states.loading');
  const icon = (
    <span className={cx(styles.spinner, styles[size])} aria-hidden="true">
      <LoaderCircle className={styles.icon} />
    </span>
  );

  if (decorative) {
    return icon;
  }
  if (block) {
    return (
      <div className={styles.block} role="status" data-testid={testId}>
        {icon}
        <span>{text}</span>
      </div>
    );
  }
  return (
    <span role="status" data-testid={testId}>
      {icon}
      <span className="sr-only">{text}</span>
    </span>
  );
}
