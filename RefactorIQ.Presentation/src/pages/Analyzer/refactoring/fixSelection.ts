import { paths } from '../../../app/paths';
import type { RefactorMode } from '../../../api/types';

/** Which fixes a preview or apply request covers: every safe fix, or the fixes of chosen findings. */
export interface FixSelection {
  mode: RefactorMode;
  /** Empty for mode 'all'. */
  smellIds: number[];
}

export const ALL_FIXES: FixSelection = { mode: 'all', smellIds: [] };

export function selectedFixes(smellIds: number[]): FixSelection {
  return { mode: 'selected', smellIds };
}

/** Address of the preview page for a selection: ?mode=all or ?smells=1,2 (survives a page reload). */
export function previewLocation(analysisId: number, selection: FixSelection): string {
  const query = selection.mode === 'all' ? 'mode=all' : `smells=${selection.smellIds.join(',')}`;
  return `${paths.preview(analysisId)}?${query}`;
}

function toSelection(values: ReadonlyArray<unknown>): FixSelection | null {
  const ids = values.map(Number);
  const valid = ids.length > 0 && ids.every((id) => Number.isSafeInteger(id) && id > 0);
  return valid ? selectedFixes([...new Set(ids)]) : null;
}

function fromRouterState(state: unknown): FixSelection | null | undefined {
  if (typeof state !== 'object' || state === null) {
    return undefined;
  }
  const { mode, smellIds } = state as { mode?: unknown; smellIds?: unknown };
  if (Array.isArray(smellIds)) {
    return toSelection(smellIds);
  }
  return mode === 'all' ? ALL_FIXES : undefined;
}

/**
 * Reads the selection of the preview page from router state ({ mode: 'all' } or { smellIds: [..] })
 * or, failing that, from the query (?mode=all or ?smells=1,2). No hint at all means "all safe fixes".
 * Returns null when the selection is present but not usable.
 */
export function readSelection(state: unknown, query: URLSearchParams): FixSelection | null {
  const fromState = fromRouterState(state);
  if (fromState !== undefined) {
    return fromState;
  }
  const smells = query.get('smells');
  if (smells !== null) {
    return toSelection(smells.split(','));
  }
  const mode = query.get('mode');
  return mode === null || mode === 'all' ? ALL_FIXES : null;
}
