import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams, useSearchParams } from 'react-router';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, ErrorState, LinkButton } from '../../components/ui';
import { parseAnalysisId } from '../Analyzer/analyzerModel';
import { readSelection } from '../Analyzer/refactoring/fixSelection';
import pageStyles from '../pages.module.css';
import { PreviewContent } from './PreviewContent';

/**
 * Route: /analyzer/:id/preview — shows what a refactoring would change before it is applied.
 * Which fixes are previewed comes from router state or the query: ?mode=all or ?smells=1,2.
 */
export default function RefactorPreviewPage() {
  const { t } = useTranslation();
  const analysisId = parseAnalysisId(useParams().id);
  const location = useLocation();
  const [query] = useSearchParams();
  const selection = useMemo(() => readSelection(location.state, query), [location.state, query]);
  const hasAnalysis = typeof analysisId === 'number';

  return (
    <div className={pageStyles.page} data-testid={testIds.pages.preview}>
      {hasAnalysis && selection !== null ? (
        <PreviewContent analysisId={analysisId} selection={selection} />
      ) : (
        // The address does not name an analysis, or the selection in it cannot be read.
        <>
          <PageHeader
            title={t('pages.preview')}
            actions={
              <LinkButton
                to={hasAnalysis ? paths.analysis(analysisId) : paths.analyzer}
                icon={<ArrowLeft />}
                testId={testIds.preview.cancelButton}
              >
                {t('actions.back')}
              </LinkButton>
            }
          />
          <Card>
            <ErrorState
              message={hasAnalysis ? t('errors:refactoring.invalid_selection') : t('errors:analysis.not_found')}
              testId={testIds.preview.invalid}
            />
          </Card>
        </>
      )}
    </div>
  );
}
