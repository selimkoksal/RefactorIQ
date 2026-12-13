import { FileSearch, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getDashboard } from '../../api/dashboard';
import type { DashboardDto } from '../../api/types';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, EmptyState, ErrorState, LinkButton, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import pageStyles from '../pages.module.css';
import styles from './DashboardPage.module.css';
import { DashboardStats } from './DashboardStats';
import { RecentAnalyses } from './RecentAnalyses';
import { RuleDistribution } from './RuleDistribution';
import { SeverityDistribution } from './SeverityDistribution';

/** Route: / — every number on this page comes from GET /api/dashboard. */
export default function DashboardPage() {
  const { t } = useTranslation();
  const { data, error, reload } = useAsync(getDashboard);

  return (
    <div className={pageStyles.page} data-testid={testIds.pages.dashboard}>
      <PageHeader
        title={t('pages.dashboard')}
        description={t('dashboard:description')}
        actions={
          <LinkButton to={paths.analyzer} variant="primary" icon={<Plus />} testId={testIds.dashboard.newAnalysis}>
            {t('dashboard:actions.newAnalysis')}
          </LinkButton>
        }
      />
      <DashboardBody dashboard={data} error={error} onRetry={reload} />
    </div>
  );
}

interface DashboardBodyProps {
  dashboard: DashboardDto | undefined;
  error: unknown;
  onRetry: () => void;
}

function DashboardBody({ dashboard, error, onRetry }: DashboardBodyProps) {
  const { t } = useTranslation();

  if (error) {
    return (
      <Card>
        <ErrorState error={error} onRetry={onRetry} />
      </Card>
    );
  }
  if (!dashboard) {
    return (
      <Card>
        <Spinner block />
      </Card>
    );
  }

  return (
    <>
      <DashboardStats dashboard={dashboard} />
      {dashboard.totalAnalyses === 0 ? (
        <Card>
          <EmptyState
            icon={<FileSearch />}
            title={t('dashboard:empty.title')}
            description={t('dashboard:empty.description')}
            action={
              <LinkButton to={paths.analyzer} testId={testIds.dashboard.emptyAction}>
                {t('dashboard:empty.action')}
              </LinkButton>
            }
            testId={testIds.dashboard.empty}
          />
        </Card>
      ) : (
        <>
          <div className={styles.distributions}>
            <SeverityDistribution distribution={dashboard.severityDistribution} />
            <RuleDistribution distribution={dashboard.ruleDistribution} />
          </div>
          <RecentAnalyses analyses={dashboard.recentAnalyses} />
        </>
      )}
    </>
  );
}
