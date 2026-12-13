import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AuditLogDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import { Badge, DataTable, type DataTableColumn } from '../../components/ui';
import { useLabels } from '../../i18n/useLabels';
import { formatDateTime } from '../../utils/format';
import styles from './AdminLogs.module.css';

/** Entity type names come from the network; only plain identifiers are used as translation keys. */
const PLAIN_IDENTIFIER = /^[A-Za-z0-9_]+$/;

interface AuditLogTableProps {
  rows: readonly AuditLogDto[];
  /** True while the list is being refreshed: the rows stay visible but dimmed. */
  busy?: boolean;
}

/** One row per recorded event, exactly as GET /api/admin/logs returned them. */
export function AuditLogTable({ rows, busy = false }: AuditLogTableProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();

  /** A dash for an absent value, with a spoken alternative. */
  function orDash(value: ReactNode): ReactNode {
    if (value !== null && value !== undefined && value !== '') {
      return value;
    }
    return (
      <span className={styles.absent}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t('labels.none')}</span>
      </span>
    );
  }

  function entityLabel(row: AuditLogDto): string | null {
    if (!row.entityType) {
      return null;
    }
    const type = PLAIN_IDENTIFIER.test(row.entityType)
      ? t(`admin:entityTypes.${row.entityType}`, { defaultValue: row.entityType })
      : row.entityType;
    return row.entityId === null ? type : t('admin:table.entityWithId', { type, id: row.entityId });
  }

  const columns: DataTableColumn<AuditLogDto>[] = [
    {
      id: 'time',
      header: t('admin:table.time'),
      width: '170px',
      cell: (row) => (
        <time className={styles.nowrap} dateTime={row.createdAtUtc} title={row.createdAtUtc}>
          {formatDateTime(row.createdAtUtc)}
        </time>
      ),
    },
    {
      id: 'user',
      header: t('labels.user'),
      cell: (row) =>
        orDash(
          row.userName && (
            <span className={styles.user} title={row.userName}>
              {row.userName}
            </span>
          ),
        ),
    },
    {
      id: 'action',
      header: t('admin:table.action'),
      cell: (row) => <span className={styles.nowrap}>{enumLabel('auditAction', row.action)}</span>,
    },
    {
      id: 'entity',
      header: t('admin:table.entity'),
      cell: (row) => {
        const label = entityLabel(row);
        return orDash(label && <span className={styles.nowrap}>{label}</span>);
      },
    },
    {
      id: 'result',
      header: t('admin:table.result'),
      cell: (row) => (
        <Badge tone={row.success ? 'success' : 'danger'} dot testId={testIds.adminLogs.result(row.id)}>
          {row.success ? t('admin:result.success') : t('admin:result.failure')}
        </Badge>
      ),
    },
    {
      id: 'message',
      header: t('admin:table.message'),
      cell: (row) => orDash(row.message && <span className={styles.message}>{row.message}</span>),
    },
    {
      id: 'ip',
      header: t('admin:table.ipAddress'),
      cell: (row) => orDash(row.ipAddress && <span className={styles.mono}>{row.ipAddress}</span>),
    },
  ];

  return (
    <DataTable
      caption={t('admin:table.caption')}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      rowTestId={(row) => testIds.adminLogs.row(row.id)}
      busy={busy}
      testId={testIds.adminLogs.table}
    />
  );
}
