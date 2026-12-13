import { useCallback, useEffect, useRef, useState } from 'react';

export interface Action<TArgs extends unknown[], TResult> {
  /** Runs the operation. Rejects with the original error, so callers can try/catch. */
  run: (...args: TArgs) => Promise<TResult>;
  /** True while the operation is in flight — use it for Button `loading` / `disabled`. */
  isRunning: boolean;
}

/**
 * Tracks the pending state of a user-triggered operation (analyse, apply, undo, delete, ...).
 *
 *   const apply = useAction((smellId: number) => applyRefactoring(id, { mode: 'selected', smellIds: [smellId] }));
 *   <Button loading={apply.isRunning} onClick={() => void handleApply(smell.id)} />
 */
export function useAction<TArgs extends unknown[], TResult>(
  operation: (...args: TArgs) => Promise<TResult>,
): Action<TArgs, TResult> {
  const [running, setRunning] = useState(0);
  const mounted = useRef(true);
  const latest = useRef(operation);

  useEffect(() => {
    latest.current = operation;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (...args: TArgs): Promise<TResult> => {
    setRunning((count) => count + 1);
    try {
      return await latest.current(...args);
    } finally {
      if (mounted.current) {
        setRunning((count) => count - 1);
      }
    }
  }, []);

  return { run, isRunning: running > 0 };
}
