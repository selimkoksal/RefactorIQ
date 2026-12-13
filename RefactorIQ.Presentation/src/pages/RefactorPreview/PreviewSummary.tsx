import { useTranslation } from 'react-i18next';
import type { RefactoringPreviewDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import { Badge } from '../../components/ui';
import { formatNumber } from '../../utils/format';
import styles from './Preview.module.css';

export interface PreviewSummaryProps {
  preview: RefactoringPreviewDto;
  /** Which fixes were previewed ("All safe fixes" or the chosen findings). */
  selectionLabel: string;
}

/** Key figures of a preview, read straight from the RefactoringPreviewDto. */
export function PreviewSummary({ preview, selectionLabel }: PreviewSummaryProps) {
  const { t } = useTranslation();
  const applied = preview.fixes.filter((fix) => fix.status === 'Applied').length;
  const rejected = preview.fixes.filter((fix) => fix.status === 'Rejected').length;

  return (
    <section className={styles.summary} aria-label={t('analyzer:preview.summaryLabel')} data-testid={testIds.preview.summary}>
      <p className={styles.selection} data-testid={testIds.preview.selection}>
        {selectionLabel}
      </p>
      <dl className={styles.tiles}>
        <div className={styles.tile}>
          <dt className={styles.label}>{t('analyzer:preview.result')}</dt>
          <dd className={styles.badge}>
            <Badge tone={preview.changed ? 'accent' : 'neutral'} dot testId={testIds.preview.changed}>
              {preview.changed ? t('analyzer:preview.changed') : t('analyzer:preview.unchanged')}
            </Badge>
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label}>{t('analyzer:preview.fixesToApply')}</dt>
          <dd className={styles.value} data-testid={testIds.preview.appliedCount}>
            {formatNumber(applied)}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label}>{t('analyzer:preview.fixesRejected')}</dt>
          <dd className={styles.value} data-testid={testIds.preview.rejectedCount}>
            {formatNumber(rejected)}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label} title={t('analyzer:preview.passesHint')}>
            {t('analyzer:preview.passes')}
          </dt>
          <dd className={styles.value} data-testid={testIds.preview.passes}>
            {formatNumber(preview.passes)}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label} title={t('analyzer:preview.fixedPointHint')}>
            {t('analyzer:preview.fixedPoint')}
          </dt>
          <dd className={styles.badge}>
            <Badge tone={preview.reachedFixedPoint ? 'success' : 'warning'} dot testId={testIds.preview.fixedPoint}>
              {preview.reachedFixedPoint ? t('analyzer:preview.fixedPointReached') : t('analyzer:preview.fixedPointNotReached')}
            </Badge>
          </dd>
        </div>
      </dl>
    </section>
  );
}
