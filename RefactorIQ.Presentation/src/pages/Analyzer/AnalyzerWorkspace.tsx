import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { getRules } from '../../api/catalog';
import type { CodeSmellDto, LanguageDto, RuleDto, SourceDiagnosticDto } from '../../api/types';
import {
  diagnosticRange,
  diagnosticToMarker,
  smellRange,
  smellToMarker,
  type EditorMarker,
  type EditorRange,
} from '../../components/editor/markers';
import { Card, ErrorState, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { useLabels } from '../../i18n/useLabels';
import { cx } from '../../utils/cx';
import { formatNumber } from '../../utils/format';
import { ActionsBar } from './actions/ActionsBar';
import { OperationResult } from './actions/OperationResult';
import styles from './Analyzer.module.css';
import { EMPTY_DRAFT, MAX_SOURCE_LENGTH } from './analyzerModel';
import { EditorPanes } from './editors/EditorPanes';
import { FindingsPanel } from './findings/FindingsPanel';
import { previewLocation, selectedFixes } from './refactoring/fixSelection';
import { SourceNotice } from './summary/SourceNotice';
import { SummaryStrip } from './summary/SummaryStrip';
import { AnalyzerToolbar } from './toolbar/AnalyzerToolbar';
import { useAnalysisActions } from './useAnalysisActions';
import { useAnalyzerWorkspace } from './useAnalyzerWorkspace';

/** The place in the original code that the user asked to see. */
interface RevealTarget {
  analysisId: number;
  /** The finding that was chosen; null for a compiler diagnostic. */
  smellId: number | null;
  range: EditorRange;
}

const NO_MARKERS: EditorMarker[] = [];
const NO_RULES: RuleDto[] = [];

export interface AnalyzerWorkspaceProps {
  /** Languages offered by GET /api/languages. */
  languages: ReadonlyArray<LanguageDto>;
  /** Used until the user picks a language (the first one the API returned). */
  defaultLanguage: LanguageDto;
}

/** The analyzer screen below the page title: toolbar, summary, actions, code and findings. */
export function AnalyzerWorkspace({ languages, defaultLanguage }: AnalyzerWorkspaceProps) {
  const { t } = useTranslation();
  const labels = useLabels();
  const navigate = useNavigate();
  const workspace = useAnalyzerWorkspace();
  const { analysis, draft, isDraft } = workspace;
  const [target, setTarget] = useState<RevealTarget | null>(null);

  const languageId = analysis?.language ?? (draft.languageId || defaultLanguage.id);
  const language = languages.find((item) => item.id === languageId) ?? defaultLanguage;

  // The rule catalogue only supplies fallback texts for rules that have no translation,
  // so a failed request is not reported: the findings stay fully usable without it.
  const loadRules = useCallback((signal: AbortSignal) => getRules(language.id, signal), [language.id]);
  const ruleList = useAsync(loadRules).data ?? NO_RULES;
  const rules = useMemo(() => new Map(ruleList.map((rule) => [rule.id, rule])), [ruleList]);

  // Findings and diagnostics always refer to the original code, which is what the source editor shows.
  const markers = useMemo(() => {
    if (analysis === null) {
      return NO_MARKERS;
    }
    return [
      ...analysis.smells.map((smell) => smellToMarker(smell, labels.smellMessage(smell))),
      ...analysis.diagnostics.map(diagnosticToMarker),
    ];
  }, [analysis, labels]);

  function startDraft(code: string, fileName: string, draftLanguageId: string): void {
    setTarget(null);
    workspace.startDraft({ languageId: draftLanguageId, fileName, code });
  }

  const actions = useAnalysisActions(analysis, {
    store: workspace.store,
    reload: workspace.reload,
    onDeleted: () => {
      // The copy in memory no longer exists on the server: going back to its address must ask again.
      workspace.reload();
      startDraft(EMPTY_DRAFT.code, EMPTY_DRAFT.fileName, language.id);
    },
  });

  function handleSourceChange(code: string): void {
    if (analysis === null) {
      workspace.updateDraft({ code });
    } else {
      // Editing analysed code: the findings no longer match, so the text becomes a new draft.
      startDraft(code, analysis.fileName, analysis.language);
    }
  }

  function handleLocate(smell: CodeSmellDto): void {
    if (analysis !== null) {
      setTarget({ analysisId: analysis.id, smellId: smell.id, range: smellRange(smell) });
    }
  }

  function handleSelectDiagnostic(diagnostic: SourceDiagnosticDto): void {
    if (analysis !== null) {
      setTarget({ analysisId: analysis.id, smellId: null, range: diagnosticRange(diagnostic) });
    }
  }

  function handlePreview(smell: CodeSmellDto): void {
    if (analysis !== null) {
      void navigate(previewLocation(analysis.id, selectedFixes([smell.id])));
    }
  }

  const isTooLong = isDraft && draft.code.length > MAX_SOURCE_LENGTH;
  const tooLongMessage = t('analyzer:upload.tooLarge', { limit: formatNumber(MAX_SOURCE_LENGTH) });
  let analyzeHint: string | undefined;
  if (!isDraft) {
    analyzeHint = t('analyzer:toolbar.analyzeLockedHint');
  } else if (isTooLong) {
    analyzeHint = tooLongMessage;
  } else if (draft.code.trim() === '') {
    analyzeHint = t('analyzer:toolbar.analyzeEmptyHint');
  }

  // A target chosen for another analysis must not mark a line in this one.
  const activeTarget = target !== null && target.analysisId === analysis?.id ? target : null;
  const showFindings = analysis !== null && analysis.status === 'Completed';

  return (
    <>
      <AnalyzerToolbar
        languages={languages}
        language={language}
        fileName={analysis?.fileName ?? (isDraft ? draft.fileName : '')}
        locked={!isDraft}
        canAnalyze={analyzeHint === undefined && !workspace.isAnalyzing}
        analyzeHint={analyzeHint}
        isAnalyzing={workspace.isAnalyzing}
        canReset={draft.code !== '' || draft.fileName !== ''}
        onLanguageChange={(id) => workspace.updateDraft({ languageId: id })}
        onFileNameChange={(fileName) => workspace.updateDraft({ fileName })}
        onSourceLoaded={(code, fileName) => startDraft(code, fileName, language.id)}
        onAnalyze={() => void workspace.analyze(language.id)}
        onReset={() => startDraft(EMPTY_DRAFT.code, EMPTY_DRAFT.fileName, language.id)}
      />
      {isTooLong && (
        <p className={styles.limit} role="alert">
          {tooLongMessage}
        </p>
      )}

      {!workspace.isValidRoute ? (
        <Card>
          <ErrorState message={t('errors:analysis.not_found')} />
        </Card>
      ) : workspace.loadError !== undefined ? (
        <Card>
          <ErrorState error={workspace.loadError} onRetry={workspace.reload} />
        </Card>
      ) : !isDraft && analysis === null ? (
        <Spinner block label={t('analyzer:loadingAnalysis')} />
      ) : (
        <>
          {analysis !== null && <SummaryStrip analysis={analysis} languageName={language.displayName} />}
          {analysis !== null && <SourceNotice analysis={analysis} onSelectDiagnostic={handleSelectDiagnostic} />}
          {analysis !== null && (
            <ActionsBar
              analysis={analysis}
              busy={actions.busy}
              onApplyAll={() => void actions.applyAll()}
              onUndo={() => void actions.undo()}
              onDownload={(version) => void actions.download(version)}
              onDelete={actions.remove}
            />
          )}
          {actions.outcome !== null && <OperationResult outcome={actions.outcome} onDismiss={actions.dismissOutcome} />}

          <div
            className={cx(
              styles.workspace,
              analysis !== null && styles.analysis,
              showFindings && styles.withFindings,
              analysis !== null && analysis.refactoredCode !== null && styles.wide,
            )}
            aria-busy={workspace.isLoading || undefined}
          >
            <div className={styles.code}>
              <EditorPanes
                editorLanguage={language.editorLanguageId}
                source={analysis?.originalCode ?? draft.code}
                refactored={analysis?.refactoredCode ?? null}
                isAnalysis={analysis !== null}
                markers={markers}
                target={activeTarget?.range ?? null}
                onSourceChange={handleSourceChange}
              />
            </div>
            {showFindings && (
              <div className={styles.findings}>
                <FindingsPanel
                  key={analysis.id}
                  smells={analysis.smells}
                  rules={rules}
                  selectedId={activeTarget?.smellId ?? null}
                  applyingId={actions.busy?.kind === 'applyOne' ? actions.busy.smellId : null}
                  busy={actions.busy !== null}
                  onLocate={handleLocate}
                  onPreview={handlePreview}
                  onApply={(smell) => void actions.applyOne(smell.id)}
                />
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
