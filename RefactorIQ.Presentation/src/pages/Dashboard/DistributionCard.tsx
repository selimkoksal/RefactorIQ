import { Card } from '../../components/ui';
import { BarList, type BarListItem } from './BarList';
import styles from './DashboardPage.module.css';

export interface DistributionCardProps {
  title: string;
  items: ReadonlyArray<BarListItem>;
  /** Shown instead of the bars when there is nothing to count. */
  emptyText: string;
  testId: string;
  emptyTestId: string;
}

/** A titled card that shows one distribution of findings as a bar list. */
export function DistributionCard({ title, items, emptyText, testId, emptyTestId }: DistributionCardProps) {
  const hasFindings = items.some((item) => item.count > 0);

  return (
    <Card title={title}>
      {hasFindings ? (
        <BarList items={items} testId={testId} />
      ) : (
        <p className={styles.muted} data-testid={emptyTestId}>
          {emptyText}
        </p>
      )}
    </Card>
  );
}
