import { FolderOpen, Trash2 } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import type { AnalysisStatus, AnalysisSummaryDto } from '../../api/types';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { Badge, Button, type BadgeTone } from '../../components/ui';
import { buttonClassName, buttonIconClassName } from '../../components/ui/Button/buttonClassName';
import { useLabels } from '../../i18n/useLabels';
import { cx } from '../../utils/cx';
import { formatDateTime, formatNumber } from '../../utils/format';
import styles from './HistoryTable.module.css';

const STATUS_TONES: Record<AnalysisStatus, BadgeTone> = {
  Completed: 'success',
  InvalidSource: 'danger',
};

export interface HistoryTableProps {
  analyses: ReadonlyArray<AnalysisSummaryDto>;
  /** Called when the user asks to delete a row; the page confirms before deleting. */
  onDelete: (analysis: AnalysisSummaryDto) => void;
  /** True while the list is being refreshed: the rows stay visible but dimmed. */
  busy?: boolean;
}

/**
 * The history list. The shared DataTable has no row click, so this page renders its own table:
 * a click anywhere on a row opens the analysis, while keyboard users use the file-name link.
 */
export function HistoryTable({ analyses, onDelete, busy = false }: HistoryTableProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();
  const navigate = useNavigate();

  const openOnRowClick = (event: MouseEvent<HTMLTableRowElement>, id: number) => {
    // Links and buttons inside the row handle their own click; selecting text must not navigate.
    const onControl = event.target instanceof Element && event.target.closest('a, button') !== null;
    const isSelectingText = Boolean(window.getSelection()?.toString());
    if (!onControl && !isSelectingText) {
      void navigate(paths.analysis(id));
    }
  };

  return (
    <div className={cx(styles.wrapper, busy && styles.busy)} aria-busy={busy || undefined}>
      <table className={styles.table} data-testid={testIds.history.table}>
        <caption className="sr-only">{t('history:table.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('labels.file')}</th>
            <th scope="col">{t('labels.language')}</th>
            <th scope="col">{t('labels.status')}</th>
            <th scope="col" className={styles.number}>
              {t('labels.lines')}
            </th>
            <th scope="col" className={styles.number}>
              {t('history:table.findings')}
            </th>
            <th scope="col" className={styles.number}>
              {t('history:table.autoFixable')}
            </th>
            <th scope="col" className={styles.number}>
              {t('history:table.applied')}
            </th>
            <th scope="col">{t('labels.createdAt')}</th>
            <th scope="col">{t('labels.updatedAt')}</th>
            <th scope="col" className={styles.actionsHeader}>
              {t('labels.actions')}
            </th>
          </tr>
        </thead>
        <tbody>
          {analyses.map((analysis) => {
            const openLabel = t('history:actions.open', { fileName: analysis.fileName });
            const deleteLabel = t('history:actions.delete', { fileName: analysis.fileName });

            return (
              <tr
                key={analysis.id}
                className={styles.row}
                onClick={(event) => openOnRowClick(event, analysis.id)}
                data-testid={testIds.history.row(analysis.id)}
              >
                <td>
                  <Link
                    to={paths.analysis(analysis.id)}
                    className={styles.fileLink}
                    data-testid={testIds.history.fileLink(analysis.id)}
                  >
                    {analysis.fileName}
                  </Link>
                </td>
                {/* The backend sends the language id; an id without a display name here is shown as it is. */}
                <td>{t(`history:languageNames.${analysis.language}`, { defaultValue: analysis.language })}</td>
                <td>
                  <Badge
                    // The value comes from the network: a status this client does not know yet stays neutral.
                    tone={STATUS_TONES[analysis.status] ?? 'neutral'}
                    title={t('history:table.sourceStatus', { status: enumLabel('sourceStatus', analysis.sourceStatus) })}
                    testId={testIds.history.status(analysis.id)}
                  >
                    {enumLabel('analysisStatus', analysis.status)}
                  </Badge>
                </td>
                <td className={styles.number}>{formatNumber(analysis.lineCount)}</td>
                <td className={styles.number}>{formatNumber(analysis.smellCount)}</td>
                <td className={styles.number}>{formatNumber(analysis.autoFixableCount)}</td>
                <td className={styles.number}>{formatNumber(analysis.appliedCount)}</td>
                <td className={styles.date}>
                  <time dateTime={analysis.createdAtUtc}>{formatDateTime(analysis.createdAtUtc)}</time>
                </td>
                <td className={styles.date}>
                  <time dateTime={analysis.updatedAtUtc}>{formatDateTime(analysis.updatedAtUtc)}</time>
                </td>
                <td>
                  <div className={styles.actions}>
                    <Link
                      to={paths.analysis(analysis.id)}
                      className={buttonClassName({ variant: 'ghost', size: 'sm' })}
                      aria-label={openLabel}
                      title={openLabel}
                      data-testid={testIds.history.open(analysis.id)}
                    >
                      <span className={buttonIconClassName} aria-hidden="true">
                        <FolderOpen />
                      </span>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 />}
                      aria-label={deleteLabel}
                      title={deleteLabel}
                      onClick={() => onDelete(analysis)}
                      testId={testIds.history.delete(analysis.id)}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
