import { useTranslation } from 'react-i18next';
import { getLanguages } from '../../api/catalog';
import type { LanguageDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, EmptyState, ErrorState, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import pageStyles from '../pages.module.css';
import { RuleBrowser } from './RuleBrowser';

interface CatalogContentProps {
  languages: LanguageDto[] | undefined;
  error: unknown;
  onRetry: () => void;
}

function CatalogContent({ languages, error, onRetry }: CatalogContentProps) {
  const { t } = useTranslation();
  const firstLanguage = languages?.[0];

  if (error) {
    return (
      <Card>
        <ErrorState error={error} onRetry={onRetry} />
      </Card>
    );
  }
  if (!languages) {
    return <Spinner block />;
  }
  if (!firstLanguage) {
    return (
      <Card>
        <EmptyState title={t('catalog:noLanguages.title')} description={t('catalog:noLanguages.description')} />
      </Card>
    );
  }
  return <RuleBrowser languages={languages} initialLanguageId={firstLanguage.id} />;
}

/** Route: /rules — the catalog of analysis rules, fed by GET /api/languages and GET /api/rules. */
export default function RuleCatalogPage() {
  const { t } = useTranslation();
  // getLanguages has a stable identity and already takes the AbortSignal, so it is the loader itself.
  const { data: languages, error, reload } = useAsync(getLanguages);

  return (
    <div className={pageStyles.page} data-testid={testIds.pages.rules}>
      <PageHeader title={t('pages.rules')} description={t('catalog:description')} />
      <CatalogContent languages={languages} error={error} onRetry={reload} />
    </div>
  );
}
