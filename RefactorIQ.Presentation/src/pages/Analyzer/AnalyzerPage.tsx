import { useTranslation } from 'react-i18next';
import { getLanguages } from '../../api/catalog';
import { testIds } from '../../app/testIds';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, EmptyState, ErrorState, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import pageStyles from '../pages.module.css';
import { AnalyzerWorkspace } from './AnalyzerWorkspace';

/**
 * Route: /analyzer (new analysis) and /analyzer/:id (a saved analysis).
 * The page first asks the API which languages exist; everything else lives in AnalyzerWorkspace.
 */
export default function AnalyzerPage() {
  const { t } = useTranslation();
  const { data: languages, error, reload } = useAsync(getLanguages);
  const defaultLanguage = languages?.[0];

  let content;
  if (error !== undefined) {
    content = (
      <Card>
        <ErrorState error={error} onRetry={reload} />
      </Card>
    );
  } else if (languages === undefined) {
    content = <Spinner block />;
  } else if (defaultLanguage === undefined) {
    content = (
      <Card>
        <EmptyState title={t('analyzer:noLanguages.title')} description={t('analyzer:noLanguages.text')} />
      </Card>
    );
  } else {
    content = <AnalyzerWorkspace languages={languages} defaultLanguage={defaultLanguage} />;
  }

  return (
    <div className={pageStyles.page} data-testid={testIds.pages.analyzer}>
      <PageHeader title={t('pages.analyzer')} description={t('analyzer:description')} />
      {content}
    </div>
  );
}
