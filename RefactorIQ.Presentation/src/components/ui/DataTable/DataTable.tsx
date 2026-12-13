import type { ReactNode } from 'react';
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
  testId?: string;
}

/** A plain, accessible table. Handle the empty case outside with <EmptyState>. */
export function DataTable<T>({ caption, columns, rows, rowKey, rowTestId, testId }: DataTableProps<T>) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table} data-testid={testId}>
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
            <tr key={rowKey(row)} data-testid={rowTestId?.(row)}>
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
