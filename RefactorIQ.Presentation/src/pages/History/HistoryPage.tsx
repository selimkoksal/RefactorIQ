import { Plus, SearchX } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteAnalysis, getAnalysis, listAnalyses } from '../../api/analyses';
import type { AnalysisSummaryDto } from '../../api/types';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { PageHeader } from '../../components/layout/PageHeader';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LinkButton,
  Pagination,
  Spinner,
  TextField,
  useToast,
} from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { useAsync } from '../../hooks/useAsync';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useFailureToast } from '../../hooks/useFailureToast';
import pageStyles from '../pages.module.css';
import styles from './HistoryPage.module.css';
import { HistoryTable } from './HistoryTable';

const PAGE_SIZE = 20;

/** Route: /history — the signed-in user's analyses with search, paging and delete. */
export default function HistoryPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const reportFailure = useFailureToast();

  const [searchText, setSearchText] = useState('');
  const search = useDebouncedValue(searchText.trim());
  // A page number belongs to one search term: a new term starts at page 1 without an extra request.
  const [paging, setPaging] = useState({ search: '', page: 1 });
  const page = paging.search === search ? paging.page : 1;
  const [pendingDelete, setPendingDelete] = useState<AnalysisSummaryDto | null>(null);

  const load = useCallback(
    (signal: AbortSignal) => listAnalyses({ page, pageSize: PAGE_SIZE, search }, signal),
    [page, search],
  );
  // The rows of the previous page or search stay on screen (dimmed) until the next result arrives.
  const { data, error, isLoading, reload } = useAsync(load, { keepPreviousData: true });

  const remove = useAction(async (analysis: AnalysisSummaryDto) => {
    // The list does not carry the concurrency token, so the current version is read first.
    const { version } = await getAnalysis(analysis.id);
    await deleteAnalysis(analysis.id, version);
  });

  const refreshAfterDelete = () => {
    const wasOnlyRowOfLaterPage = data?.items.length === 1 && page > 1;
    if (wasOnlyRowOfLaterPage) {
      setPaging({ search, page: page - 1 });
    } else {
      reload();
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    try {
      await remove.run(pendingDelete);
      toast.success(t('toast.analysisDeleted', { fileName: pendingDelete.fileName }));
      refreshAfterDelete();
    } catch (deleteError) {
      // A 409 means the analysis changed elsewhere, a 404 that it is already gone: refresh the list.
      if (reportFailure(deleteError)) {
        reload();
      }
    } finally {
      setPendingDelete(null);
    }
  };

  const renderList = () => {
    if (error) {
      return <ErrorState error={error} onRetry={reload} />;
    }
    if (!data) {
      return <Spinner block />;
    }
    if (data.totalCount === 0 && search) {
      return (
        <EmptyState
          icon={<SearchX />}
          title={t('history:noResults.title', { search })}
          description={t('history:noResults.description')}
          action={
            <Button onClick={() => setSearchText('')} testId={testIds.history.clearSearch}>
              {t('history:actions.clearSearch')}
            </Button>
          }
          testId={testIds.history.noResults}
        />
      );
    }
    if (data.totalCount === 0) {
      return (
        <EmptyState
          title={t('history:empty.title')}
          description={t('history:empty.description')}
          action={
            <LinkButton to={paths.analyzer} testId={testIds.history.emptyAction}>
              {t('history:empty.action')}
            </LinkButton>
          }
          testId={testIds.history.empty}
        />
      );
    }
    return (
      <>
        {data.items.length === 0 ? (
          // Possible when rows were deleted elsewhere while a later page was open.
          <p className={styles.pageEmpty}>{t('history:pageEmpty')}</p>
        ) : (
          <HistoryTable analyses={data.items} onDelete={setPendingDelete} busy={isLoading} />
        )}
        <Pagination
          page={data.page}
          pageSize={data.pageSize}
          totalCount={data.totalCount}
          onPageChange={(nextPage) => setPaging({ search, page: nextPage })}
          disabled={isLoading}
        />
      </>
    );
  };

  return (
    <div className={pageStyles.page} data-testid={testIds.pages.history}>
      <PageHeader
        title={t('pages.history')}
        description={t('history:description')}
        actions={
          <LinkButton to={paths.analyzer} variant="primary" icon={<Plus />} testId={testIds.history.newAnalysis}>
            {t('history:actions.newAnalysis')}
          </LinkButton>
        }
      />

      <div role="search" className={styles.toolbar}>
        <TextField
          type="search"
          label={t('history:search.label')}
          hideLabel
          placeholder={t('history:search.placeholder')}
          value={searchText}
          onChange={setSearchText}
          maxLength={200}
          autoComplete="off"
          className={styles.search}
          testId={testIds.history.searchInput}
        />
      </div>

      <Card padded={false}>{renderList()}</Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('deleteAnalysis.title')}
        message={t('deleteAnalysis.message', { fileName: pendingDelete?.fileName ?? '' })}
        confirmLabel={t('deleteAnalysis.confirm')}
        tone="danger"
        busy={remove.isRunning}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
