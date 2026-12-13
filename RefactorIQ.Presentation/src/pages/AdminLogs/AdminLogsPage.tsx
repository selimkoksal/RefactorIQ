import { ListFilter, RefreshCw, ScrollText, ShieldAlert } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAuditLogs } from '../../api/admin';
import { isApiError } from '../../api/http';
import { testIds } from '../../app/testIds';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button, Card, EmptyState, ErrorState, Pagination, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import pageStyles from '../pages.module.css';
import { AuditLogFilters, type ActionFilter } from './AuditLogFilters';
import { AuditLogTable } from './AuditLogTable';

const PAGE_SIZE = 25;

/** The API answers 403 (auth.forbidden) when the signed-in user is not an administrator. */
function isForbidden(error: unknown): boolean {
  return isApiError(error) && error.status === 403;
}

/** Route: /admin/logs (Admin only) — GET /api/admin/logs with paging and filters. */
export default function AdminLogsPage() {
  const { t } = useTranslation();
  const [action, setAction] = useState<ActionFilter>('');
  const [userName, setUserName] = useState('');
  const [page, setPage] = useState(1);
  const userNameQuery = useDebouncedValue(userName.trim());

  const load = useCallback(
    (signal: AbortSignal) =>
      getAuditLogs({ page, pageSize: PAGE_SIZE, action: action || undefined, userName: userNameQuery || undefined }, signal),
    [page, action, userNameQuery],
  );
  // The rows of the previous page or filter stay on screen (dimmed) until the next result arrives.
  const { data: logs, error, isLoading, reload } = useAsync(load, { keepPreviousData: true });
  const hasFilter = action !== '' || userNameQuery !== '';

  // A changed filter always starts again at the first page.
  function changeAction(value: ActionFilter) {
    setAction(value);
    setPage(1);
  }

  function changeUserName(value: string) {
    setUserName(value);
    setPage(1);
  }

  function clearFilters() {
    setAction('');
    setUserName('');
    setPage(1);
  }

  function renderLogs() {
    if (error) {
      return <ErrorState error={error} onRetry={reload} />;
    }
    if (!logs) {
      return <Spinner block />;
    }
    return (
      <>
        {logs.items.length > 0 ? (
          <AuditLogTable rows={logs.items} busy={isLoading} />
        ) : hasFilter ? (
          <EmptyState
            icon={<ListFilter aria-hidden="true" />}
            title={t('admin:empty.filteredTitle')}
            description={t('states.noResults')}
            action={<Button onClick={clearFilters}>{t('admin:filters.clear')}</Button>}
            testId={testIds.adminLogs.empty}
          />
        ) : (
          <EmptyState
            icon={<ScrollText aria-hidden="true" />}
            title={t('admin:empty.title')}
            description={t('admin:empty.description')}
            testId={testIds.adminLogs.empty}
          />
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} totalCount={logs.totalCount} onPageChange={setPage} disabled={isLoading} />
      </>
    );
  }

  if (isForbidden(error)) {
    return (
      <div className={pageStyles.page} data-testid={testIds.pages.adminLogs}>
        <PageHeader title={t('pages.adminLogs')} />
        <Card>
          <EmptyState
            icon={<ShieldAlert aria-hidden="true" />}
            title={t('forbidden.title')}
            description={t('admin:forbidden.description')}
            testId={testIds.ui.forbidden}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className={pageStyles.page} data-testid={testIds.pages.adminLogs}>
      <PageHeader
        title={t('pages.adminLogs')}
        description={t('admin:description')}
        actions={
          <Button icon={<RefreshCw />} onClick={reload} loading={isLoading} testId={testIds.adminLogs.refresh}>
            {t('actions.refresh')}
          </Button>
        }
      />
      <AuditLogFilters
        action={action}
        userName={userName}
        onActionChange={changeAction}
        onUserNameChange={changeUserName}
        onClear={clearFilters}
      />
      <Card padded={false}>{renderLogs()}</Card>
    </div>
  );
}
