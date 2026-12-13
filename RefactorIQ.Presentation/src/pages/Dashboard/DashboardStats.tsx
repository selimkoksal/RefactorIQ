import { CircleCheck, FileSearch, ScanSearch, Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DashboardDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import styles from './DashboardPage.module.css';
import { StatCard } from './StatCard';

export interface DashboardStatsProps {
  dashboard: Pick<DashboardDto, 'totalAnalyses' | 'totalSmells' | 'autoFixableSmells' | 'appliedRefactorings'>;
}

/** The four totals of the dashboard endpoint, shown without any client-side arithmetic. */
export function DashboardStats({ dashboard }: DashboardStatsProps) {
  const { t } = useTranslation();

  return (
    <section aria-label={t('dashboard:stats.label')} data-testid={testIds.dashboard.stats}>
      <dl className={styles.stats}>
        <StatCard
          label={t('dashboard:stats.totalAnalyses')}
          value={dashboard.totalAnalyses}
          icon={<FileSearch />}
          testId={testIds.dashboard.totalAnalyses}
        />
        <StatCard
          label={t('dashboard:stats.totalSmells')}
          value={dashboard.totalSmells}
          icon={<ScanSearch />}
          testId={testIds.dashboard.totalSmells}
        />
        <StatCard
          label={t('dashboard:stats.autoFixableSmells')}
          value={dashboard.autoFixableSmells}
          icon={<Wrench />}
          testId={testIds.dashboard.autoFixableSmells}
        />
        <StatCard
          label={t('dashboard:stats.appliedRefactorings')}
          value={dashboard.appliedRefactorings}
          icon={<CircleCheck />}
          testId={testIds.dashboard.appliedRefactorings}
        />
      </dl>
    </section>
  );
}
