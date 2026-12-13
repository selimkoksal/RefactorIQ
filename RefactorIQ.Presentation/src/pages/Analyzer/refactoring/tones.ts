import type { BadgeTone } from '../../../components/ui';

/*
 * Badge colours for the statuses the backend reports. Unknown values fall back to neutral,
 * so a status added on the server is still shown (with its raw name) instead of being hidden.
 */

const VALIDATION_TONES: Record<string, BadgeTone> = {
  Passed: 'success',
  Failed: 'danger',
  Unavailable: 'warning',
  NotRun: 'neutral',
  NotValidated: 'neutral',
};

const FIX_TONES: Record<string, BadgeTone> = {
  Applied: 'success',
  Rejected: 'danger',
  NotApplicable: 'neutral',
};

const SUGGESTION_TONES: Record<string, BadgeTone> = {
  Pending: 'accent',
  Applied: 'success',
  Rejected: 'danger',
  Advisory: 'neutral',
};

const SOURCE_TONES: Record<string, BadgeTone> = {
  Valid: 'success',
  SyntaxErrors: 'danger',
  CompilationErrors: 'warning',
};

const DIAGNOSTIC_TONES: Record<string, BadgeTone> = {
  Error: 'danger',
  Warning: 'warning',
  Info: 'info',
};

/** ValidationStatus of a suggestion or the status of a ValidationReportDto stage. */
export function validationTone(status: string): BadgeTone {
  return VALIDATION_TONES[status] ?? 'neutral';
}

export function fixTone(status: string): BadgeTone {
  return FIX_TONES[status] ?? 'neutral';
}

export function suggestionTone(status: string): BadgeTone {
  return SUGGESTION_TONES[status] ?? 'neutral';
}

export function sourceTone(status: string): BadgeTone {
  return SOURCE_TONES[status] ?? 'neutral';
}

export function diagnosticTone(level: string): BadgeTone {
  return DIAGNOSTIC_TONES[level] ?? 'neutral';
}
