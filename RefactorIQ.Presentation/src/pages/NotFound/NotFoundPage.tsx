import { Compass } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { PageHeader } from '../../components/layout/PageHeader';
import { LinkButton } from '../../components/ui/Button/LinkButton';
import { Card } from '../../components/ui/Card/Card';
import { EmptyState } from '../../components/ui/EmptyState/EmptyState';
import styles from '../pages.module.css';

/** Route: * (any unknown address inside the signed-in area) */
export default function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className={styles.page} data-testid={testIds.pages.notFound}>
      <PageHeader title={t('pages.notFound')} />
      <Card>
        <EmptyState
          icon={<Compass aria-hidden="true" />}
          title={t('pages.notFound')}
          description={t('notFound.description')}
          action={
            <LinkButton to={paths.dashboard} variant="primary" testId={testIds.notFound.homeLink}>
              {t('notFound.action')}
            </LinkButton>
          }
        />
      </Card>
    </div>
  );
}
