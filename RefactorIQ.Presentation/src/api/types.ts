/*
 * TypeScript mirror of the C# DTOs in RefactorIQ.Common/Dtos and the enums in RefactorIQ.Common/Enums.
 * JSON is camelCase, enums travel as strings, `version` is a number, dates are ISO-8601 UTC strings.
 * Keep this file in sync with the backend — it is the only place where the wire format is described.
 */

// ---- Enums (sent as strings; mirror of RefactorIQ.Common/Enums/Enums.cs) ---------------------

export type UserRole = 'User' | 'Admin';

/** Listed from least to most serious; exported as a value because filters and charts enumerate it. */
export const SEVERITIES = ['Info', 'Low', 'Medium', 'High'] as const;
export type Severity = (typeof SEVERITIES)[number];

export type RuleCategory = 'Redundancy' | 'Complexity' | 'Maintainability';

export type AnalysisStatus = 'Completed' | 'InvalidSource';

export type SourceStatus = 'Valid' | 'SyntaxErrors' | 'CompilationErrors';

export type SmellStatus = 'Open' | 'Fixed';

export type SuggestionKind = 'Automatic' | 'Manual';

export type RefactoringStatus = 'Pending' | 'Applied' | 'Rejected' | 'Advisory';

/** Validation result stored on a single suggestion. */
export type ValidationStatus = 'NotValidated' | 'Passed' | 'Failed' | 'Unavailable';

/** Result of one stage in a ValidationReportDto. Show exactly what the backend sent. */
export type ValidationStageStatus = 'Passed' | 'Failed' | 'NotRun' | 'Unavailable';

export type FixStatus = 'Applied' | 'Rejected' | 'NotApplicable';

export type DiagnosticLevel = 'Info' | 'Warning' | 'Error';

/** Exported as a value because the audit-log filter lists every action. */
export const AUDIT_ACTIONS = [
  'UserRegistered',
  'LoginSucceeded',
  'LoginFailed',
  'AnalysisStarted',
  'AnalysisCompleted',
  'AnalysisFailed',
  'RefactoringRequested',
  'RefactoringApplied',
  'RefactoringRejected',
  'RefactoringUndone',
  'ValidationFailed',
  'AnalysisDeleted',
  'UnauthorizedAccess',
  'ApplicationError',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Query value of GET /api/analyses/{id}/download?version= */
export type CodeVersion = 'original' | 'refactored';

export type RefactorMode = 'all' | 'selected';

// ---- Shared -------------------------------------------------------------------------------

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

/** RFC 7807 body returned for every failed request. */
export interface ProblemDetails {
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
}

// ---- Auth (AuthDtos.cs) -------------------------------------------------------------------

export interface RegisterRequest {
  userName: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  userNameOrEmail: string;
  password: string;
}

export interface UserDto {
  id: number;
  userName: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  expiresAtUtc: string;
  user: UserDto;
}

// ---- Catalog (CatalogDtos.cs) -------------------------------------------------------------

export interface LanguageDto {
  id: string;
  displayName: string;
  /** Monaco language id to use in the editor. */
  editorLanguageId: string;
  fileExtensions: string[];
}

export interface CodeSampleDto {
  name: string;
  fileName: string;
  content: string;
}

export interface RuleDto {
  id: string;
  language: string;
  name: string;
  category: RuleCategory;
  severity: Severity;
  description: string;
  rationale: string;
  suggestion: string;
  supportsAutoFix: boolean;
  detectionCriteria: string;
  safetyConditions: string[];
  exampleBefore: string;
  exampleAfter: string;
  parameters: Record<string, string>;
}

// ---- Analyses (AnalysisDtos.cs) -----------------------------------------------------------

export interface CreateAnalysisRequest {
  language: string;
  fileName?: string | null;
  sourceCode: string;
}

export interface AnalysisQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface AnalysisSummaryDto {
  id: number;
  fileName: string;
  language: string;
  status: AnalysisStatus;
  sourceStatus: SourceStatus;
  lineCount: number;
  smellCount: number;
  autoFixableCount: number;
  appliedCount: number;
  hasRefactoredCode: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface SourceDiagnosticDto {
  code: string;
  message: string;
  level: DiagnosticLevel;
  /** 1-based. */
  line: number;
  /** 1-based. */
  column: number;
}

export interface RefactoringSuggestionDto {
  id: number;
  kind: SuggestionKind;
  description: string;
  originalSnippet: string | null;
  suggestedSnippet: string | null;
  appliedStatus: RefactoringStatus;
  validationStatus: ValidationStatus;
  /** A reason code (see reasons.json) when the fix was rejected or rolled back. */
  failureReason: string | null;
  appliedAtUtc: string | null;
}

export interface CodeSmellDto {
  id: number;
  ruleId: string;
  ruleName: string;
  category: RuleCategory;
  severity: Severity;
  /** English finding message; translate with rules.<ruleId>.message + messageArgs. */
  description: string;
  messageArgs: Record<string, string>;
  /** Positions are 1-based and always refer to originalCode. */
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  snippet: string;
  isAutoFixable: boolean;
  /** A reason code (see reasons.json) when isAutoFixable is false. */
  notFixableReason: string | null;
  status: SmellStatus;
  suggestions: RefactoringSuggestionDto[];
}

export interface AnalysisDetailDto {
  id: number;
  fileName: string;
  language: string;
  status: AnalysisStatus;
  sourceStatus: SourceStatus;
  sourceHash: string;
  lineCount: number;
  durationMs: number;
  originalCode: string;
  /** null until at least one refactoring has been applied. */
  refactoredCode: string | null;
  diagnostics: SourceDiagnosticDto[];
  smells: CodeSmellDto[];
  appliedCount: number;
  followUpFixCount: number;
  canUndo: boolean;
  /** Optimistic concurrency token; send it back as expectedVersion / ?version=. */
  version: number;
  createdAtUtc: string;
  updatedAtUtc: string;
}

// ---- Refactoring (RefactoringDtos.cs) -----------------------------------------------------

export interface RefactorRequest {
  mode: RefactorMode;
  smellIds?: number[] | null;
  expectedVersion?: number | null;
  /** Apply only: the previewHash of the preview the user confirmed (omit when no preview was shown). */
  previewHash?: string | null;
}

export interface UndoRequest {
  expectedVersion?: number | null;
}

export interface FixResultDto {
  ruleId: string;
  smellId: number | null;
  line: number;
  status: FixStatus;
  reasonCode: string | null;
  before: string | null;
  after: string | null;
  pass: number;
}

export interface ValidationReportDto {
  syntaxValidation: ValidationStageStatus;
  compilationValidation: ValidationStageStatus;
  semanticPreconditions: ValidationStageStatus;
  diagnostics: SourceDiagnosticDto[];
}

export interface RefactoringPreviewDto {
  currentCode: string;
  previewCode: string;
  changed: boolean;
  fixes: FixResultDto[];
  passes: number;
  reachedFixedPoint: boolean;
  validation: ValidationReportDto;
  version: number;
  previewHash: string;
}

export interface RefactoringResultDto {
  analysis: AnalysisDetailDto;
  changed: boolean;
  appliedCount: number;
  rejectedCount: number;
  fixes: FixResultDto[];
  passes: number;
  reachedFixedPoint: boolean;
  validation: ValidationReportDto;
}

// ---- Dashboard and admin (DashboardDtos.cs) -----------------------------------------------

export interface CountByKeyDto {
  key: string;
  count: number;
}

export interface DashboardDto {
  totalAnalyses: number;
  totalSmells: number;
  autoFixableSmells: number;
  appliedRefactorings: number;
  severityDistribution: CountByKeyDto[];
  ruleDistribution: CountByKeyDto[];
  recentAnalyses: AnalysisSummaryDto[];
}

export interface AuditLogQuery {
  page?: number;
  pageSize?: number;
  action?: AuditAction;
  userName?: string;
}

export interface AuditLogDto {
  id: number;
  createdAtUtc: string;
  userName: string | null;
  action: AuditAction;
  entityType: string | null;
  entityId: number | null;
  success: boolean;
  message: string | null;
  ipAddress: string | null;
}
