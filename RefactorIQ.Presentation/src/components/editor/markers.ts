import type { CodeSmellDto, Severity, SourceDiagnosticDto } from '../../api/types';

/** A squiggle in the editor. Lines and columns are 1-based, like the API and Monaco. */
export interface EditorMarker {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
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

/** Marker for a finding. Pass the translated message (useLabels().smellMessage(smell)). */
export function smellToMarker(smell: CodeSmellDto, message: string): EditorMarker {
  return {
    startLine: smell.startLine,
    startColumn: smell.startColumn,
    endLine: smell.endLine,
    endColumn: smell.endColumn,
    message,
    severity: SMELL_SEVERITY[smell.severity] ?? 'info',
    code: smell.ruleId,
  };
}

/** Marker for a compiler diagnostic. It has a single position; Monaco widens it to the word there. */
export function diagnosticToMarker(diagnostic: SourceDiagnosticDto): EditorMarker {
  return {
    startLine: diagnostic.line,
    startColumn: diagnostic.column,
    endLine: diagnostic.line,
    endColumn: diagnostic.column,
    message: diagnostic.message,
    severity: diagnostic.level === 'Error' ? 'error' : diagnostic.level === 'Warning' ? 'warning' : 'info',
    code: diagnostic.code,
  };
}
