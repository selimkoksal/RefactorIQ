import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../../app/testIds';
import { formatNumber } from '../../../utils/format';
import { Button } from '../Button/Button';
import styles from './Pagination.module.css';

export interface PaginationProps {
  /** Current page, 1-based (as in PagedResult.page). */
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  /** Disables the buttons, e.g. while the next page is loading. */
  disabled?: boolean;
  testId?: string;
}

/** "1–20 of 57" with previous/next buttons. Renders nothing when there are no items. */
export function Pagination({ page, pageSize, totalCount, onPageChange, disabled = false, testId = testIds.ui.pagination }: PaginationProps) {
  const { t } = useTranslation();

  if (totalCount <= 0 || pageSize <= 0) {
    return null;
  }

  const pages = Math.ceil(totalCount / pageSize);
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalCount);

  return (
    <nav className={styles.pagination} aria-label={t('pagination.label')} data-testid={testId}>
      <span data-testid={testIds.ui.paginationStatus}>
        {t('pagination.range', { from: formatNumber(from), to: formatNumber(to), total: formatNumber(totalCount) })}
      </span>
      <div className={styles.controls}>
        <Button
          size="sm"
          icon={<ChevronLeft />}
          aria-label={t('pagination.previous')}
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
          testId={testIds.ui.paginationPrevious}
        />
        <span aria-current="page">{t('pagination.page', { page: formatNumber(page), pages: formatNumber(pages) })}</span>
        <Button
          size="sm"
          icon={<ChevronRight />}
          aria-label={t('pagination.next')}
          disabled={disabled || page >= pages}
          onClick={() => onPageChange(page + 1)}
          testId={testIds.ui.paginationNext}
        />
      </div>
    </nav>
  );
}
