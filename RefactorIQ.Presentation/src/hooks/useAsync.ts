import { useCallback, useEffect, useState } from 'react';
import { isAbortError } from '../api/http';

export interface AsyncOptions {
  /**
   * Keep showing the previous result while a different `load` runs — for paged or filtered lists,
   * where the rows should stay on screen (dimmed) instead of being replaced by a spinner.
   * Default: false (a new `load` starts from an empty state).
   */
  keepPreviousData?: boolean;
}

export interface AsyncState<T> {
  /** Last loaded value. Kept while reloading; cleared when `load` itself changes (unless keepPreviousData). */
  data: T | undefined;
  /** The caught error (usually an ApiError) when the last load failed. */
  error: unknown;
  /** True while a request is running (first load and reloads). */
  isLoading: boolean;
  /** Runs `load` again, e.g. after a mutation or from a "Try again" button. */
  reload: () => void;
  /** Replaces the data without a request, e.g. with the object returned by a POST. */
  setData: (data: T) => void;
}

interface Settled<T> {
  load: unknown;
  attempt: number;
  data: T | undefined;
  error: unknown;
}

/**
 * Loads data when the component mounts and whenever `load` changes.
 * Wrap `load` in useCallback and list what it depends on — a new function identity means "load again".
 * The AbortSignal is aborted when the component unmounts or a newer load starts.
 *
 *   const load = useCallback((signal: AbortSignal) => getAnalysis(id, signal), [id]);
 *   const { data, error, isLoading, reload } = useAsync(load);
 */
export function useAsync<T>(
  load: (signal: AbortSignal) => Promise<T>,
  { keepPreviousData = false }: AsyncOptions = {},
): AsyncState<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setSettled({ load, attempt, data, error: undefined });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted && !isAbortError(error)) {
          setSettled((previous) => ({
            load,
            attempt,
            data: previous?.load === load ? previous.data : undefined,
            error,
          }));
        }
      },
    );
    return () => controller.abort();
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((current) => current + 1), []);
  const setData = useCallback(
    (data: T) => setSettled({ load, attempt, data, error: undefined }),
    [load, attempt],
  );

  const sameLoad = settled?.load === load;
  const isCurrent = sameLoad && settled.attempt === attempt;

  return {
    data: sameLoad || keepPreviousData ? settled?.data : undefined,
    error: isCurrent ? settled.error : undefined,
    isLoading: !isCurrent,
    reload,
    setData,
  };
}
