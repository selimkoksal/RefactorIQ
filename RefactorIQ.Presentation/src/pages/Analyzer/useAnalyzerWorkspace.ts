import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { createAnalysis } from '../../api/analyses';
import type { AnalysisDetailDto } from '../../api/types';
import { paths } from '../../app/paths';
import { useToast } from '../../components/ui';
import { EMPTY_DRAFT, parseAnalysisId, type Draft } from './analyzerModel';
import { useAnalysisEntry } from './useAnalysisEntry';

export interface AnalyzerWorkspace {
  /** False when the address holds something that is not an analysis id (/analyzer/abc). */
  isValidRoute: boolean;
  /** The saved analysis on screen, or null while the user works on a draft. */
  analysis: AnalysisDetailDto | null;
  /** True when the screen shows a draft (no saved analysis is being shown or loaded). */
  isDraft: boolean;
  draft: Draft;
  loadError: unknown;
  isLoading: boolean;
  isAnalyzing: boolean;
  /** Changes language or file name of the draft. */
  updateDraft: (changes: Partial<Draft>) => void;
  /** Replaces the draft; when a saved analysis is on screen this starts a new draft from it. */
  startDraft: (draft: Draft) => void;
  /** Sends the draft to the server and opens the resulting analysis. */
  analyze: (languageId: string) => Promise<void>;
  /** Keeps an analysis returned by apply/undo. */
  store: (analysis: AnalysisDetailDto) => void;
  /** Marks the copy in memory as out of date: it is fetched again when (and only when) it is shown. */
  reload: () => void;
}

/**
 * State of the analyzer screen. The address decides what is shown:
 *   /analyzer      → the draft (editable code that has not been analysed yet)
 *   /analyzer/:id  → the saved analysis with that id
 * Analysing a draft creates an analysis and moves to its address; changing the code of a
 * saved analysis starts a new draft and moves back to /analyzer.
 */
export function useAnalyzerWorkspace(): AnalyzerWorkspace {
  const route = parseAnalysisId(useParams().id);
  const routeId = typeof route === 'number' ? route : null;
  const navigate = useNavigate();
  const toast = useToast();

  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Navigation is not instant. `detached` switches the screen to the draft in the same render
  // in which the user changed the code, so the editor never shows the old text in between.
  // It is reset as soon as the address changes (React's "adjust state when a prop changes" pattern).
  const [detached, setDetached] = useState(false);
  const [seenRoute, setSeenRoute] = useState(route);
  if (seenRoute !== route) {
    setSeenRoute(route);
    setDetached(false);
  }

  const isDraft = route === null || detached;
  // While the draft is on screen no saved analysis is needed, so none is requested.
  const entry = useAnalysisEntry(isDraft ? null : routeId);

  function updateDraft(changes: Partial<Draft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function startDraft(next: Draft): void {
    setDraft(next);
    if (route !== null) {
      setDetached(true);
      void navigate(paths.analyzer);
    }
  }

  async function analyze(languageId: string): Promise<void> {
    if (isAnalyzing) {
      return;
    }
    setIsAnalyzing(true);
    try {
      const analysis = await createAnalysis({
        language: languageId,
        fileName: draft.fileName.trim() || null,
        sourceCode: draft.code,
      });
      entry.store(analysis);
      void navigate(paths.analysis(analysis.id));
    } catch (error) {
      toast.apiError(error);
    } finally {
      setIsAnalyzing(false);
    }
  }

  return {
    isValidRoute: route !== 'invalid',
    analysis: entry.analysis,
    isDraft,
    draft,
    loadError: entry.error,
    isLoading: entry.isLoading,
    isAnalyzing,
    updateDraft,
    startDraft,
    analyze,
    store: entry.store,
    reload: entry.reload,
  };
}
