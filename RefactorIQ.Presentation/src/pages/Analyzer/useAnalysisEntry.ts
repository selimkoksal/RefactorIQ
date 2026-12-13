import { useCallback, useEffect, useState } from 'react';
import { getAnalysis } from '../../api/analyses';
import { isAbortError } from '../../api/http';
import type { AnalysisDetailDto } from '../../api/types';

interface Entry {
  id: number;
  analysis: AnalysisDetailDto | null;
  error: unknown;
  /** True when the copy in memory must be fetched again (after a 409, or "Try again"). */
  stale: boolean;
}

export interface AnalysisEntry {
  /** The analysis with the requested id, or null while it is loading or after a failed load. */
  analysis: AnalysisDetailDto | null;
  /** The error of the last failed load of the requested id. */
  error: unknown;
  /** True while a request for the requested id is running. */
  isLoading: boolean;
  /** Keeps an analysis the server just returned (create, apply, undo) so it need not be fetched again. */
  store: (analysis: AnalysisDetailDto) => void;
  /** Fetches the requested analysis again; the current copy stays visible meanwhile. */
  reload: () => void;
}

/**
 * Holds the saved analysis that belongs to the id in the address bar.
 * It is fetched only when it is not already in memory — an analysis returned by
 * POST /api/analyses or by apply/undo is stored directly, which avoids a second request.
 */
export function useAnalysisEntry(id: number | null): AnalysisEntry {
  const [entry, setEntry] = useState<Entry | null>(null);

  const current = entry !== null && entry.id === id ? entry : null;
  const mustFetch = id !== null && (current === null || current.stale);

  useEffect(() => {
    if (id === null || !mustFetch) {
      return;
    }
    const controller = new AbortController();
    getAnalysis(id, controller.signal).then(
      (analysis) => {
        if (!controller.signal.aborted) {
          setEntry({ id, analysis, error: undefined, stale: false });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted && !isAbortError(error)) {
          setEntry({ id, analysis: null, error, stale: false });
        }
      },
    );
    return () => controller.abort();
  }, [id, mustFetch]);

  const store = useCallback((analysis: AnalysisDetailDto) => {
    setEntry({ id: analysis.id, analysis, error: undefined, stale: false });
  }, []);

  const reload = useCallback(() => {
    setEntry((previous) => (previous === null ? null : { ...previous, error: undefined, stale: true }));
  }, []);

  return {
    analysis: current?.analysis ?? null,
    error: current?.error,
    isLoading: mustFetch,
    store,
    reload,
  };
}
