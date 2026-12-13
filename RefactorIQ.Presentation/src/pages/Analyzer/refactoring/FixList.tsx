import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FixResultDto } from '../../../api/types';
import { Badge } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import styles from './Refactoring.module.css';
import { fixTone } from './tones';

export interface FixListProps {
  fixes: ReadonlyArray<FixResultDto>;
  /** Accessible name of the list. */
  label: string;
  /** Shows the code before and after each fix. Default: false (status, rule, line, pass and reason only). */
  showCode?: boolean;
  testId?: string;
  itemTestId?: (index: number) => string;
}

/** What the refactoring engine did with each attempted fix, including the reason for a rejection. */
export function FixList({ fixes, label, showCode = false, testId, itemTestId }: FixListProps) {
  const { t } = useTranslation();
  const { enumLabel, reason, ruleText } = useLabels();

  return (
    <ol className={styles.fixes} aria-label={label} data-testid={testId}>
      {fixes.map((fix, index) => {
        const ruleName = ruleText(fix.ruleId, 'name', '');
        return (
          // Fix results carry no id; the list is replaced as a whole, so the index is a stable key.
          <li key={index} className={styles.fix} data-testid={itemTestId?.(index)} data-status={fix.status}>
            <div className={styles.fixHead}>
              <Badge tone={fixTone(fix.status)}>{enumLabel('fixStatus', fix.status)}</Badge>
              <span className={styles.fixRule}>
                <code>{fix.ruleId}</code>
                {ruleName && <span>{ruleName}</span>}
              </span>
              <span className={styles.fixMeta}>
                {t('analyzer:fixes.line', { line: fix.line })} · {t('analyzer:fixes.pass', { pass: fix.pass })}
              </span>
              {fix.smellId === null && (
                <Badge title={t('analyzer:fixes.followUpHint')}>{t('analyzer:fixes.followUp')}</Badge>
              )}
            </div>
            {fix.reasonCode && <p className={styles.fixReason}>{reason(fix.reasonCode)}</p>}
            {showCode && (fix.before !== null || fix.after !== null) && (
              <div className={styles.change}>
                <div className={styles.side}>
                  <span className="sr-only">{t('analyzer:fixes.before')}</span>
                  <pre className={styles.code}>{fix.before ?? ''}</pre>
                </div>
                <ArrowRight className={styles.arrow} aria-hidden="true" />
                <div className={styles.side}>
                  <span className="sr-only">{t('analyzer:fixes.after')}</span>
                  <pre className={styles.code}>{fix.after ?? ''}</pre>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
