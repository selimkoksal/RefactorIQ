import { useTranslation } from 'react-i18next';
import type { AnalysisDetailDto } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Badge } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import { formatDateTime, formatNumber } from '../../../utils/format';
import { summarize } from '../analyzerModel';
import { sourceTone, validationTone } from '../refactoring/tones';
import styles from './Summary.module.css';

export interface SummaryStripProps {
  analysis: AnalysisDetailDto;
  /** Display name of the analysis language, e.g. "C#". */
  languageName: string;
}

/** Key figures of the analysis on screen. Every value comes from the AnalysisDetailDto. */
export function SummaryStrip({ analysis, languageName }: SummaryStripProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();
  const summary = summarize(analysis);

  return (
    <section className={styles.summary} aria-label={t('analyzer:summary.label')} data-testid={testIds.analyzer.summary}>
      <p className={styles.meta}>
        <span className={styles.fileName}>{analysis.fileName}</span>
        <span>{languageName}</span>
        <span>{t('analyzer:summary.lines', { lines: formatNumber(analysis.lineCount) })}</span>
        <span>{t('analyzer:summary.duration', { duration: formatNumber(analysis.durationMs) })}</span>
        <span>{t('analyzer:summary.created', { date: formatDateTime(analysis.createdAtUtc) })}</span>
      </p>

      <dl className={styles.tiles}>
        <div className={styles.tile}>
          <dt className={styles.label}>{t('analyzer:summary.findings')}</dt>
          <dd className={styles.value} data-testid={testIds.analyzer.smellCount}>
            {formatNumber(summary.total)}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label}>{t('analyzer:summary.autoFixable')}</dt>
          <dd className={styles.value} data-testid={testIds.analyzer.autoFixableCount}>
            {formatNumber(summary.autoFixable)}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label}>{t('analyzer:summary.applied')}</dt>
          <dd className={styles.value}>
            <span data-testid={testIds.analyzer.appliedCount}>{formatNumber(summary.applied)}</span>
            {summary.followUp > 0 && (
              <span className={styles.extra} title={t('analyzer:summary.followUpHint')}>
                {t('analyzer:summary.followUp', { followUp: formatNumber(summary.followUp) })}
              </span>
            )}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label}>{t('analyzer:summary.source')}</dt>
          <dd className={styles.badges}>
            <Badge tone={sourceTone(analysis.sourceStatus)} dot testId={testIds.analyzer.sourceStatus}>
              {enumLabel('sourceStatus', analysis.sourceStatus)}
            </Badge>
            <Badge
              tone={analysis.status === 'Completed' ? 'neutral' : 'danger'}
              title={t('analyzer:summary.analysisStatus')}
              testId={testIds.analyzer.status}
            >
              {enumLabel('analysisStatus', analysis.status)}
            </Badge>
          </dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.label} title={t('analyzer:summary.validationHint')}>
            {t('analyzer:summary.validation')}
          </dt>
          <dd className={styles.badges} data-testid={testIds.analyzer.validationState}>
            {summary.validation.length === 0 ? (
              <span className={styles.none}>{t('analyzer:summary.validationNone')}</span>
            ) : (
              summary.validation.map((entry) => (
                <Badge key={entry.status} tone={validationTone(entry.status)}>
                  {enumLabel('validationStatus', entry.status)} · {formatNumber(entry.count)}
                </Badge>
              ))
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
