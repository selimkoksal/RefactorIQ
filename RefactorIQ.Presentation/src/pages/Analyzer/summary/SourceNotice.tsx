import { CircleAlert, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AnalysisDetailDto, SourceDiagnosticDto } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { useLabels } from '../../../i18n/useLabels';
import { cx } from '../../../utils/cx';
import { DiagnosticList } from '../refactoring/DiagnosticList';
import styles from './Summary.module.css';

export interface SourceNoticeProps {
  analysis: AnalysisDetailDto;
  /** Jumps to a diagnostic in the editor. */
  onSelectDiagnostic: (diagnostic: SourceDiagnosticDto) => void;
}

/**
 * Explains what the compiler front end said about the source:
 *  - syntax errors: nothing was detected, the diagnostics tell why;
 *  - compilation errors: findings are reported, automatic fixes are disabled.
 * Renders nothing for valid source without diagnostics.
 */
export function SourceNotice({ analysis, onSelectDiagnostic }: SourceNoticeProps) {
  const { t } = useTranslation();
  const { reason } = useLabels();
  const isInvalid = analysis.status === 'InvalidSource';
  const hasCompilationErrors = !isInvalid && analysis.sourceStatus === 'CompilationErrors';

  if (!isInvalid && !hasCompilationErrors && analysis.diagnostics.length === 0) {
    return null;
  }

  return (
    <section
      className={cx(styles.notice, isInvalid && styles.danger, hasCompilationErrors && styles.warning)}
      aria-label={t('analyzer:diagnostics.title')}
      data-testid={testIds.analyzer.sourceNotice}
    >
      {isInvalid && (
        <div className={styles.noticeHead} role="status">
          <CircleAlert className={styles.noticeIcon} aria-hidden="true" />
          <div>
            <p className={styles.noticeTitle}>{t('analyzer:notice.invalidTitle')}</p>
            <p className={styles.noticeText}>{t('analyzer:notice.invalidText')}</p>
          </div>
        </div>
      )}
      {hasCompilationErrors && (
        <div className={styles.noticeHead} role="status">
          <TriangleAlert className={styles.noticeIcon} aria-hidden="true" />
          <div>
            <p className={styles.noticeTitle}>{t('analyzer:notice.compilationTitle')}</p>
            <p className={styles.noticeText}>{reason('SourceHasCompilationErrors')}</p>
          </div>
        </div>
      )}
      {analysis.diagnostics.length > 0 && (
        <div className={styles.noticeBody}>
          <h2 className={styles.noticeListTitle}>
            {t('analyzer:diagnostics.heading', { total: analysis.diagnostics.length })}
          </h2>
          <div className={styles.noticeList}>
            <DiagnosticList
              diagnostics={analysis.diagnostics}
              label={t('analyzer:diagnostics.title')}
              onSelect={onSelectDiagnostic}
              testId={testIds.analyzer.diagnostics}
              itemTestId={testIds.analyzer.diagnosticItem}
            />
          </div>
        </div>
      )}
    </section>
  );
}
