import type { CodeSmellDto, Severity, SourceDiagnosticDto } from '../../api/types';

/** A place in the code. Lines and columns are 1-based, like the API and Monaco. */
export interface EditorRange {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

/** A squiggle in the editor. */
export interface EditorMarker extends EditorRange {
  /** Shown when the user hovers the squiggle. */
  message: string;
  severity: 'error' | 'warning' | 'info' | 'hint';
  /** Short identifier shown next to the message, e.g. the rule id "RF001" or "CS1002". */
  code?: string;
}

// Code smells are advice, never errors: errors are reserved for compiler diagnostics.
const SMELL_SEVERITY: Record<Severity, EditorMarker['severity']> = {
  High: 'warning',
  Medium: 'warning',
  Low: 'info',
  Info: 'hint',
};

/** Where a finding is in the original code. Returns a new object on every call. */
export function smellRange(smell: CodeSmellDto): EditorRange {
  return {
    startLine: smell.startLine,
    startColumn: smell.startColumn,
    endLine: smell.endLine,
    endColumn: smell.endColumn,
  };
}

/** Marker for a finding. Pass the translated message (useLabels().smellMessage(smell)). */
export function smellToMarker(smell: CodeSmellDto, message: string): EditorMarker {
  return {
    ...smellRange(smell),
    message,
    severity: SMELL_SEVERITY[smell.severity] ?? 'info',
    code: smell.ruleId,
  };
}

/** A compiler diagnostic has a single position (an empty range at its line and column). */
export function diagnosticRange(diagnostic: SourceDiagnosticDto): EditorRange {
  return {
    startLine: diagnostic.line,
    startColumn: diagnostic.column,
    endLine: diagnostic.line,
    endColumn: diagnostic.column,
  };
}

/** Marker for a compiler diagnostic. Monaco widens its empty range to the word at that position. */
export function diagnosticToMarker(diagnostic: SourceDiagnosticDto): EditorMarker {
  return {
    ...diagnosticRange(diagnostic),
    message: diagnostic.message,
    severity: diagnostic.level === 'Error' ? 'error' : diagnostic.level === 'Warning' ? 'warning' : 'info',
    code: diagnostic.code,
  };
}
