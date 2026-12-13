import { applyRefactoring, previewRefactoring } from '../../../api/analyses';
import type { AnalysisDetailDto, RefactoringResultDto } from '../../../api/types';
import type { FixSelection } from './fixSelection';

/**
 * Applies fixes straight from the analyzer screen. The server is asked for a preview first:
 * an apply request confirms one specific result through its previewHash, and expectedVersion
 * makes the request fail with 409 when the analysis on screen is no longer the latest one.
 */
export async function applyFixes(
  analysis: Pick<AnalysisDetailDto, 'id' | 'version'>,
  selection: FixSelection,
): Promise<RefactoringResultDto> {
  const request = { mode: selection.mode, smellIds: selection.smellIds, expectedVersion: analysis.version };
  const preview = await previewRefactoring(analysis.id, request);
  return applyRefactoring(analysis.id, { ...request, previewHash: preview.previewHash });
}
