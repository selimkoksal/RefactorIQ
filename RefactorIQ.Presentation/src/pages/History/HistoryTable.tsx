import { FolderOpen, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import type { AnalysisStatus, AnalysisSummaryDto } from '../../api/types';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { Badge, Button, DataTable, LinkButton, type BadgeTone, type DataTableColumn } from '../../components/ui';
import { useLabels } from '../../i18n/useLabels';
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
 * The history list. A click anywhere on a row opens the analysis; keyboard users use the
 * file-name link or the "open" button of the row.
 */
export function HistoryTable({ analyses, onDelete, busy = false }: HistoryTableProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();
  const navigate = useNavigate();

  function dateCell(value: string) {
    return (
      <time dateTime={value} className={styles.date}>
        {formatDateTime(value)}
      </time>
    );
  }

  const columns: DataTableColumn<AnalysisSummaryDto>[] = [
    {
      id: 'file',
      header: t('labels.file'),
      cell: (row) => (
        <Link to={paths.analysis(row.id)} className={styles.fileLink} data-testid={testIds.history.fileLink(row.id)}>
          {row.fileName}
        </Link>
      ),
    },
    { id: 'language', header: t('labels.language'), cell: (row) => enumLabel('language', row.language) },
    {
      id: 'status',
      header: t('labels.status'),
      cell: (row) => (
        <Badge
          // The value comes from the network: a status this client does not know yet stays neutral.
          tone={STATUS_TONES[row.status] ?? 'neutral'}
          title={t('history:table.sourceStatus', { status: enumLabel('sourceStatus', row.sourceStatus) })}
          testId={testIds.history.status(row.id)}
        >
          {enumLabel('analysisStatus', row.status)}
        </Badge>
      ),
    },
    { id: 'lines', header: t('labels.lines'), align: 'right', cell: (row) => formatNumber(row.lineCount) },
    { id: 'findings', header: t('history:table.findings'), align: 'right', cell: (row) => formatNumber(row.smellCount) },
    {
      id: 'autoFixable',
      header: t('history:table.autoFixable'),
      align: 'right',
      cell: (row) => formatNumber(row.autoFixableCount),
    },
    { id: 'applied', header: t('history:table.applied'), align: 'right', cell: (row) => formatNumber(row.appliedCount) },
    { id: 'created', header: t('labels.createdAt'), cell: (row) => dateCell(row.createdAtUtc) },
    { id: 'updated', header: t('labels.updatedAt'), cell: (row) => dateCell(row.updatedAtUtc) },
    {
      id: 'actions',
      header: t('labels.actions'),
      align: 'right',
      cell: (row) => {
        const openLabel = t('history:actions.open', { fileName: row.fileName });
        const deleteLabel = t('history:actions.delete', { fileName: row.fileName });
        return (
          <div className={styles.actions}>
            <LinkButton
              to={paths.analysis(row.id)}
              variant="ghost"
              size="sm"
              icon={<FolderOpen />}
              aria-label={openLabel}
              title={openLabel}
              testId={testIds.history.open(row.id)}
            />
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash2 />}
              aria-label={deleteLabel}
              title={deleteLabel}
              onClick={() => onDelete(row)}
              testId={testIds.history.delete(row.id)}
            />
          </div>
        );
      },
    },
  ];

  return (
    <DataTable
      caption={t('history:table.caption')}
      columns={columns}
      rows={analyses}
      rowKey={(row) => row.id}
      rowTestId={(row) => testIds.history.row(row.id)}
      onRowClick={(row) => void navigate(paths.analysis(row.id))}
      busy={busy}
      dense
      testId={testIds.history.table}
    />
  );
}
