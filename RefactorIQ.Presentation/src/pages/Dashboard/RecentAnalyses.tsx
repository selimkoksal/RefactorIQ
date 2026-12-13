import { History } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { AnalysisSummaryDto } from '../../api/types';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { Card, DataTable, LinkButton, type DataTableColumn } from '../../components/ui';
import { useLabels } from '../../i18n/useLabels';
import { cx } from '../../utils/cx';
import { formatDateTime, formatNumber } from '../../utils/format';
import styles from './DashboardPage.module.css';

export interface RecentAnalysesProps {
  analyses: ReadonlyArray<AnalysisSummaryDto>;
}

/** The latest analyses as sent by the dashboard endpoint; each file name opens its analysis. */
export function RecentAnalyses({ analyses }: RecentAnalysesProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();

  const columns: DataTableColumn<AnalysisSummaryDto>[] = [
    {
      id: 'file',
      header: t('labels.file'),
      cell: (row) => (
        <Link to={paths.analysis(row.id)} className={styles.fileLink} data-testid={testIds.dashboard.recentLink(row.id)}>
          {row.fileName}
        </Link>
      ),
    },
    {
      id: 'language',
      header: t('labels.language'),
      cell: (row) => enumLabel('language', row.language),
    },
    {
      id: 'findings',
      header: t('dashboard:recent.findings'),
      align: 'right',
      cell: (row) => formatNumber(row.smellCount),
    },
    {
      id: 'applied',
      header: t('dashboard:recent.applied'),
      align: 'right',
      cell: (row) => formatNumber(row.appliedCount),
    },
    {
      id: 'date',
      header: t('labels.date'),
      cell: (row) => (
        <time dateTime={row.createdAtUtc} className={styles.date}>
          {formatDateTime(row.createdAtUtc)}
        </time>
      ),
    },
  ];

  return (
    <Card
      title={t('dashboard:recent.title')}
      padded={false}
      actions={
        <LinkButton to={paths.history} variant="ghost" size="sm" icon={<History />} testId={testIds.dashboard.viewHistory}>
          {t('dashboard:actions.viewHistory')}
        </LinkButton>
      }
    >
      {analyses.length === 0 ? (
        <p className={cx(styles.muted, styles.padded)} data-testid={testIds.dashboard.recentEmpty}>
          {t('dashboard:recent.empty')}
        </p>
      ) : (
        <DataTable
          caption={t('dashboard:recent.caption')}
          columns={columns}
          rows={analyses}
          rowKey={(row) => row.id}
          rowTestId={(row) => testIds.dashboard.recentRow(row.id)}
          testId={testIds.dashboard.recentAnalyses}
        />
      )}
    </Card>
  );
}
