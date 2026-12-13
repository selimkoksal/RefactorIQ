import type { MouseEvent, ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import styles from './DataTable.module.css';

export interface DataTableColumn<T> {
  /** Stable key of the column. */
  id: string;
  /** Translated column heading. */
  header: string;
  /** Renders the cell for one row. */
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  /** CSS width, e.g. '120px' or '20%'. */
  width?: string;
}

export interface DataTableProps<T> {
  /** Describes the table for screen readers (not shown on screen). */
  caption: string;
  columns: ReadonlyArray<DataTableColumn<T>>;
  rows: ReadonlyArray<T>;
  rowKey: (row: T) => string | number;
  /** data-testid for each row, e.g. testIds.history.row(row.id). */
  rowTestId?: (row: T) => string;
  /**
   * Makes the whole row clickable. This is a mouse convenience only: keep a real link or button
   * in one of the cells, so keyboard and screen-reader users can do the same thing.
   */
  onRowClick?: (row: T) => void;
  /** True while the rows are being refreshed: they stay visible but dimmed. */
  busy?: boolean;
  /** Tighter cells and wrapping headers, for tables with many columns. */
  dense?: boolean;
  testId?: string;
}

/** Links, buttons and form controls inside a row handle their own click. */
const INTERACTIVE = 'a, button, input, select, textarea, label';

/** A plain, accessible table. Handle the empty case outside with <EmptyState>. */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  rowTestId,
  onRowClick,
  busy = false,
  dense = false,
  testId,
}: DataTableProps<T>) {
  function handleRowClick(event: MouseEvent<HTMLTableRowElement>, row: T): void {
    const onControl = event.target instanceof Element && event.target.closest(INTERACTIVE) !== null;
    // Dragging across a row to select its text must not count as a click on the row.
    const isSelectingText = Boolean(window.getSelection()?.toString());
    if (!onControl && !isSelectingText) {
      onRowClick?.(row);
    }
  }

  return (
    <div className={cx(styles.wrapper, busy && styles.busy)} aria-busy={busy || undefined}>
      <table className={cx(styles.table, dense && styles.dense)} data-testid={testId}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cx(column.align === 'right' && styles.right, column.align === 'center' && styles.center)}
                style={column.width ? { width: column.width } : undefined}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className={cx(onRowClick && styles.clickable)}
              onClick={onRowClick ? (event) => handleRowClick(event, row) : undefined}
              data-testid={rowTestId?.(row)}
            >
              {columns.map((column) => (
                <td
                  key={column.id}
                  className={cx(column.align === 'right' && styles.right, column.align === 'center' && styles.center)}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
