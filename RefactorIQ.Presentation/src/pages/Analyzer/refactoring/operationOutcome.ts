import type { FixResultDto, RefactoringResultDto, ValidationReportDto } from '../../../api/types';

export type OperationKind = 'apply' | 'undo';

/**
 * What the server answered to the last apply or undo, without the (large) analysis itself.
 * It is shown under the actions and can travel in router state from the preview page.
 */
export interface OperationOutcome {
  kind: OperationKind;
  analysisId: number;
  /** Version the analysis had after the operation: the outcome is shown only while it is still current. */
  version: number;
  changed: boolean;
  appliedCount: number;
  rejectedCount: number;
  fixes: FixResultDto[];
  passes: number;
  reachedFixedPoint: boolean;
  validation: ValidationReportDto;
}

export function toOutcome(kind: OperationKind, result: RefactoringResultDto): OperationOutcome {
  return {
    kind,
    analysisId: result.analysis.id,
    version: result.analysis.version,
    changed: result.changed,
    appliedCount: result.appliedCount,
    rejectedCount: result.rejectedCount,
    fixes: result.fixes,
    passes: result.passes,
    reachedFixedPoint: result.reachedFixedPoint,
    validation: result.validation,
  };
}

/** Router state that hands an outcome to the analyzer page. */
export function outcomeState(outcome: OperationOutcome): { outcome: OperationOutcome } {
  return { outcome };
}

/** Reads an outcome back from router state; anything that does not look like one is ignored. */
export function readOutcome(state: unknown): OperationOutcome | null {
  if (typeof state !== 'object' || state === null || !('outcome' in state)) {
    return null;
  }
  const candidate = state.outcome as Partial<OperationOutcome> | null;
  const usable =
    typeof candidate === 'object' &&
    candidate !== null &&
    (candidate.kind === 'apply' || candidate.kind === 'undo') &&
    typeof candidate.analysisId === 'number' &&
    typeof candidate.version === 'number' &&
    Array.isArray(candidate.fixes) &&
    typeof candidate.validation === 'object' &&
    candidate.validation !== null;
  return usable ? (candidate as OperationOutcome) : null;
}
