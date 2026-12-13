import type {
  AnalysisDetailDto,
  CodeSmellDto,
  CodeVersion,
  RefactoringSuggestionDto,
  Severity,
} from '../../api/types';

/*
 * Pure helpers of the analyzer screen: no React, no HTTP. Everything here only reads the
 * DTOs the backend sent — nothing is computed that the backend did not report.
 */

/** Mirrors AnalysisOptions.MaxSourceLength on the server (characters). The server enforces it again. */
export const MAX_SOURCE_LENGTH = 200_000;

/** Mirrors the [StringLength(200)] rule of CreateAnalysisRequest.FileName. */
export const MAX_FILE_NAME_LENGTH = 200;

/** Code the user is still editing; it becomes an analysis when "Analyze" is pressed. */
export interface Draft {
  /** Empty until the user picks a language: the first language of the API is used then. */
  languageId: string;
  fileName: string;
  code: string;
}

export const EMPTY_DRAFT: Draft = { languageId: '', fileName: '', code: '' };

/** A 1-based range in the original code, as the API and Monaco use it. */
export interface SourceRange {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

/** The :id route parameter: null on /analyzer, 'invalid' when it is not a positive whole number. */
export function parseAnalysisId(param: string | undefined): number | null | 'invalid' {
  if (param === undefined) {
    return null;
  }
  return /^[1-9]\d{0,9}$/.test(param) ? Number(param) : 'invalid';
}

// ---- Findings ---------------------------------------------------------------------------------

export function automaticSuggestion(smell: CodeSmellDto): RefactoringSuggestionDto | undefined {
  return smell.suggestions.find((suggestion) => suggestion.kind === 'Automatic');
}

/** A fix can be requested only for a fixable finding whose automatic suggestion is still pending. */
export function hasPendingFix(smell: CodeSmellDto): boolean {
  return smell.isAutoFixable && automaticSuggestion(smell)?.appliedStatus === 'Pending';
}

export type FixFilter = 'auto' | 'manual';
export type FindingSort = 'position' | 'severity' | 'rule';

export interface FindingFilters {
  /** '' = every severity. */
  severity: Severity | '';
  /** '' = every rule. */
  ruleId: string;
  /** '' = fixable and not fixable. */
  fix: FixFilter | '';
  sort: FindingSort;
}

export const DEFAULT_FILTERS: FindingFilters = { severity: '', ruleId: '', fix: '', sort: 'position' };

const SEVERITY_RANK: Record<Severity, number> = { High: 0, Medium: 1, Low: 2, Info: 3 };

function byPosition(a: CodeSmellDto, b: CodeSmellDto): number {
  return (
    a.startLine - b.startLine ||
    a.startColumn - b.startColumn ||
    a.endLine - b.endLine ||
    a.endColumn - b.endColumn ||
    a.id - b.id
  );
}

// Ordinal comparison: rule ids must sort the same way in every interface language.
function byRule(a: CodeSmellDto, b: CodeSmellDto): number {
  if (a.ruleId === b.ruleId) {
    return byPosition(a, b);
  }
  return a.ruleId < b.ruleId ? -1 : 1;
}

function bySeverity(a: CodeSmellDto, b: CodeSmellDto): number {
  return (SEVERITY_RANK[a.severity] ?? 99) - (SEVERITY_RANK[b.severity] ?? 99) || byPosition(a, b);
}

const COMPARERS: Record<FindingSort, (a: CodeSmellDto, b: CodeSmellDto) => number> = {
  position: byPosition,
  severity: bySeverity,
  rule: byRule,
};

/** The findings that pass the filters, in the chosen order. Returns a new array. */
export function selectFindings(smells: ReadonlyArray<CodeSmellDto>, filters: FindingFilters): CodeSmellDto[] {
  return smells
    .filter(
      (smell) =>
        (filters.severity === '' || smell.severity === filters.severity) &&
        (filters.ruleId === '' || smell.ruleId === filters.ruleId) &&
        (filters.fix === '' || (filters.fix === 'auto') === smell.isAutoFixable),
    )
    .sort(COMPARERS[filters.sort]);
}

/** Distinct rule ids of the findings, sorted, for the rule filter. */
export function ruleIdsOf(smells: ReadonlyArray<CodeSmellDto>): string[] {
  return [...new Set(smells.map((smell) => smell.ruleId))].sort();
}

// ---- Summary ----------------------------------------------------------------------------------

export interface ValidationCount {
  /** A ValidationStatus value exactly as the backend stored it on the suggestions. */
  status: string;
  count: number;
}

export interface AnalysisSummary {
  total: number;
  autoFixable: number;
  applied: number;
  followUp: number;
  /** How many automatic suggestions carry each validation status (only statuses that occur). */
  validation: ValidationCount[];
}

const VALIDATION_ORDER = ['Passed', 'Failed', 'Unavailable', 'NotValidated'];

function validationRank(status: string): number {
  const index = VALIDATION_ORDER.indexOf(status);
  return index === -1 ? VALIDATION_ORDER.length : index;
}

export function summarize(analysis: AnalysisDetailDto): AnalysisSummary {
  const counts = new Map<string, number>();
  for (const smell of analysis.smells) {
    for (const suggestion of smell.suggestions) {
      if (suggestion.kind === 'Automatic') {
        counts.set(suggestion.validationStatus, (counts.get(suggestion.validationStatus) ?? 0) + 1);
      }
    }
  }
  return {
    total: analysis.smells.length,
    autoFixable: analysis.smells.filter((smell) => smell.isAutoFixable).length,
    applied: analysis.appliedCount,
    followUp: analysis.followUpFixCount,
    validation: [...counts]
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => validationRank(a.status) - validationRank(b.status)),
  };
}

// ---- Download ---------------------------------------------------------------------------------

/** File name used when the server sent no Content-Disposition: "Order.cs" → "Order.refactored.cs". */
export function downloadFileName(fileName: string, version: CodeVersion): string {
  const name = fileName || 'analysis';
  if (version === 'original') {
    return name;
  }
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${name.slice(0, dot)}.refactored${name.slice(dot)}` : `${name}.refactored`;
}
