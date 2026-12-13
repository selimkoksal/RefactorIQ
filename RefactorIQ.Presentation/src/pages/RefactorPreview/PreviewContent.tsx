import { ArrowLeft, Check, FileCheck2 } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { applyRefactoring, getAnalysis, previewRefactoring } from '../../api/analyses';
import { getLanguages } from '../../api/catalog';
import { isStaleStateError } from '../../api/http';
import type { AnalysisDetailDto, RefactoringPreviewDto } from '../../api/types';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { DiffViewer } from '../../components/editor/DiffViewer';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button, Card, EmptyState, ErrorState, LinkButton, Spinner, useToast } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { useAsync } from '../../hooks/useAsync';
import { DiagnosticList } from '../Analyzer/refactoring/DiagnosticList';
import { FixList } from '../Analyzer/refactoring/FixList';
import type { FixSelection } from '../Analyzer/refactoring/fixSelection';
import { outcomeState, toOutcome } from '../Analyzer/refactoring/operationOutcome';
import { useOutcomeToast } from '../Analyzer/refactoring/useOutcomeToast';
import { ValidationStages } from '../Analyzer/refactoring/ValidationStages';
import styles from './Preview.module.css';
import { PreviewSummary } from './PreviewSummary';

export interface PreviewContentProps {
  analysisId: number;
  selection: FixSelection;
}

interface PreviewData {
  analysis: AnalysisDetailDto;
  preview: RefactoringPreviewDto;
}

/** Names the previewed findings by rule and position, e.g. "RF001 (12:9)". */
function describeSelection(selection: FixSelection, analysis: AnalysisDetailDto): string {
  return selection.smellIds
    .map((id) => {
      const smell = analysis.smells.find((candidate) => candidate.id === id);
      return smell ? `${smell.ruleId} (${smell.startLine}:${smell.startColumn})` : `#${id}`;
    })
    .join(', ');
}

/**
 * Loads the analysis and asks the server for a preview of the selected fixes. Nothing is saved
 * until "Apply", which sends the version and the hash of exactly this preview back: if the
 * analysis changed in the meantime the server answers 409 and the preview is loaded again.
 */
export function PreviewContent({ analysisId, selection }: PreviewContentProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const announce = useOutcomeToast();
  const backTo = paths.analysis(analysisId);

  const load = useCallback(
    async (signal: AbortSignal): Promise<PreviewData> => {
      const analysis = await getAnalysis(analysisId, signal);
      const preview = await previewRefactoring(
        analysisId,
        { mode: selection.mode, smellIds: selection.smellIds, expectedVersion: analysis.version },
        signal,
      );
      return { analysis, preview };
    },
    [analysisId, selection],
  );
  const { data, error, isLoading, reload } = useAsync(load);
  // Only needed for syntax colours; without it the diff is shown as plain text.
  const languages = useAsync(getLanguages).data;

  const apply = useAction((preview: RefactoringPreviewDto) =>
    applyRefactoring(analysisId, {
      mode: selection.mode,
      smellIds: selection.smellIds,
      expectedVersion: preview.version,
      previewHash: preview.previewHash,
    }),
  );

  async function handleApply(): Promise<void> {
    if (data === undefined) {
      return;
    }
    try {
      const outcome = toOutcome('apply', await apply.run(data.preview));
      announce(outcome);
      void navigate(backTo, { state: outcomeState(outcome) });
    } catch (applyError) {
      if (isStaleStateError(applyError)) {
        toast.warning(t('toast.stalePreviewReloaded'));
        reload();
      } else {
        toast.apiError(applyError);
      }
    }
  }

  const canApply = data !== undefined && data.preview.changed && !isLoading && error === undefined;
  const header = (
    <PageHeader
      title={t('pages.preview')}
      description={data?.analysis.fileName}
      actions={
        <>
          <LinkButton to={backTo} icon={<ArrowLeft />} testId={testIds.preview.cancelButton}>
            {t('actions.back')}
          </LinkButton>
          <Button
            variant="primary"
            icon={<Check />}
            loading={apply.isRunning}
            disabled={!canApply}
            onClick={() => void handleApply()}
            testId={testIds.preview.applyButton}
          >
            {t('actions.apply')}
          </Button>
        </>
      }
    />
  );

  if (error !== undefined) {
    return (
      <>
        {header}
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      </>
    );
  }
  if (data === undefined) {
    return (
      <>
        {header}
        <Spinner block label={t('analyzer:preview.loading')} />
      </>
    );
  }

  const { analysis, preview } = data;
  const editorLanguage = languages?.find((language) => language.id === analysis.language)?.editorLanguageId;
  const selectionLabel =
    selection.mode === 'all'
      ? t('analyzer:preview.selectionAll')
      : t('analyzer:preview.selectionSelected', { findings: describeSelection(selection, analysis) });

  return (
    <>
      {header}
      <PreviewSummary preview={preview} selectionLabel={selectionLabel} />

      {preview.changed ? (
        <Card title={t('analyzer:preview.diffTitle')} subtitle={t('analyzer:preview.diffSubtitle')} padded={false}>
          <div className={styles.diff}>
            <DiffViewer
              original={preview.currentCode}
              modified={preview.previewCode}
              language={editorLanguage}
              bordered={false}
              ariaLabel={t('analyzer:preview.diffLabel')}
              testId={testIds.preview.diff}
            />
          </div>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<FileCheck2 aria-hidden="true" />}
            title={t('analyzer:preview.noChangesTitle')}
            description={t('analyzer:preview.noChangesText')}
            testId={testIds.preview.noChanges}
          />
        </Card>
      )}

      <div className={styles.columns}>
        <Card title={t('analyzer:preview.fixesTitle')} subtitle={t('analyzer:preview.fixesSubtitle')} padded={false}>
          {preview.fixes.length === 0 ? (
            <EmptyState title={t('analyzer:preview.noFixes')} testId={testIds.preview.noFixes} />
          ) : (
            <FixList
              fixes={preview.fixes}
              label={t('analyzer:preview.fixesTitle')}
              showCode
              testId={testIds.preview.fixList}
              itemTestId={testIds.preview.fixItem}
            />
          )}
        </Card>

        <Card title={t('analyzer:validation.title')} subtitle={t('analyzer:validation.disclaimer')} padded={false}>
          <div className={styles.validation}>
            <ValidationStages
              report={preview.validation}
              testIds={{
                root: testIds.preview.validation,
                syntax: testIds.preview.validationSyntax,
                compilation: testIds.preview.validationCompilation,
                semantic: testIds.preview.validationSemantic,
              }}
            />
          </div>
          {preview.validation.diagnostics.length > 0 && (
            <div className={styles.validationDiagnostics}>
              <DiagnosticList
                diagnostics={preview.validation.diagnostics}
                label={t('analyzer:diagnostics.title')}
                testId={testIds.preview.validationDiagnostics}
              />
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
