import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { applyRefactoring, deleteAnalysis, downloadAnalysis, undoRefactoring } from '../../api/analyses';
import type { AnalysisDetailDto, CodeVersion, RefactoringResultDto } from '../../api/types';
import { useToast } from '../../components/ui';
import { useFailureToast } from '../../hooks/useFailureToast';
import { saveBlob } from '../../utils/download';
import { downloadFileName } from './analyzerModel';
import { ALL_FIXES, selectedFixes, type FixSelection } from './refactoring/fixSelection';
import {
  readOutcome,
  toOutcome,
  type OperationKind,
  type OperationOutcome,
} from './refactoring/operationOutcome';
import { useOutcomeToast } from './refactoring/useOutcomeToast';

/** The operation that is running; used to show a spinner on the right button and block the others. */
export type BusyAction =
  | { kind: 'applyAll' }
  | { kind: 'applyOne'; smellId: number }
  | { kind: 'undo' }
  | { kind: 'delete' }
  | { kind: 'download'; version: CodeVersion };

export interface AnalysisActionHandlers {
  /** Keeps the analysis returned by apply/undo. */
  store: (analysis: AnalysisDetailDto) => void;
  /** Fetches the analysis again (after a 409 or a 404). */
  reload: () => void;
  /** Called after the analysis was deleted on the server. */
  onDeleted: () => void;
}

export interface AnalysisActions {
  busy: BusyAction | null;
  /** Result of the last apply/undo, while it still describes the analysis on screen. */
  outcome: OperationOutcome | null;
  dismissOutcome: () => void;
  applyAll: () => Promise<void>;
  applyOne: (smellId: number) => Promise<void>;
  undo: () => Promise<void>;
  remove: () => Promise<void>;
  download: (version: CodeVersion) => Promise<void>;
}

/**
 * Applies fixes straight from the analyzer screen. No previewHash is sent, because the user did
 * not confirm a preview here; expectedVersion makes the request fail with 409 when the analysis
 * on screen is no longer the latest one. (The preview page sends the hash of what it showed.)
 */
function applyFixes(analysis: AnalysisDetailDto, selection: FixSelection): Promise<RefactoringResultDto> {
  return applyRefactoring(analysis.id, {
    mode: selection.mode,
    smellIds: selection.smellIds,
    expectedVersion: analysis.version,
  });
}

/**
 * The server operations of a saved analysis: apply, undo, delete and download.
 * One operation runs at a time; every failure becomes a translated toast (useFailureToast),
 * and a 409 ("the analysis changed in the meantime") or a 404 reloads the analysis.
 */
export function useAnalysisActions(
  analysis: AnalysisDetailDto | null,
  handlers: AnalysisActionHandlers,
): AnalysisActions {
  const { t } = useTranslation();
  const toast = useToast();
  const location = useLocation();
  const announce = useOutcomeToast();
  const reportFailure = useFailureToast();
  const [busy, setBusy] = useState<BusyAction | null>(null);
  // The preview page hands over the outcome of its "Apply" in router state.
  const [outcome, setOutcome] = useState<OperationOutcome | null>(() => readOutcome(location.state));

  async function run(action: BusyAction, operation: (current: AnalysisDetailDto) => Promise<void>): Promise<void> {
    if (analysis === null || busy !== null) {
      return;
    }
    setBusy(action);
    try {
      await operation(analysis);
    } catch (error) {
      // A 409 means the analysis changed elsewhere, a 404 that it is gone: fetch it again.
      if (reportFailure(error)) {
        handlers.reload();
      }
    } finally {
      setBusy(null);
    }
  }

  function finish(kind: OperationKind, result: RefactoringResultDto): void {
    const next = toOutcome(kind, result);
    handlers.store(result.analysis);
    setOutcome(next);
    announce(next);
  }

  const isCurrent =
    outcome !== null && analysis !== null && outcome.analysisId === analysis.id && outcome.version === analysis.version;

  return {
    busy,
    outcome: isCurrent ? outcome : null,
    dismissOutcome: () => setOutcome(null),
    applyAll: () => run({ kind: 'applyAll' }, async (current) => finish('apply', await applyFixes(current, ALL_FIXES))),
    applyOne: (smellId) =>
      run({ kind: 'applyOne', smellId }, async (current) =>
        finish('apply', await applyFixes(current, selectedFixes([smellId]))),
      ),
    undo: () =>
      run({ kind: 'undo' }, async (current) => finish('undo', await undoRefactoring(current.id, current.version))),
    remove: () =>
      run({ kind: 'delete' }, async (current) => {
        await deleteAnalysis(current.id, current.version);
        toast.success(t('toast.analysisDeleted', { fileName: current.fileName }));
        handlers.onDeleted();
      }),
    download: (version) =>
      run({ kind: 'download', version }, async (current) => {
        const file = await downloadAnalysis(current.id, version);
        saveBlob(file.blob, file.fileName ?? downloadFileName(current.fileName, version));
      }),
  };
}
