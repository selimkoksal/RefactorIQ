/*
 * TypeScript mirror of the C# DTOs in RefactorIQ.Common/Dtos and the enums in RefactorIQ.Common/Enums.
 * JSON is camelCase, enums travel as strings, `version` is a number, dates are ISO-8601 UTC strings.
 * Keep this file in sync with the backend — it is the only place where the wire format is described.
 */

// ---- Enums (sent as strings) ---------------------------------------------------------------

export const USER_ROLES = ['User', 'Admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SEVERITIES = ['Info', 'Low', 'Medium', 'High'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const RULE_CATEGORIES = ['Redundancy', 'Complexity', 'Maintainability'] as const;
export type RuleCategory = (typeof RULE_CATEGORIES)[number];

export const ANALYSIS_STATUSES = ['Completed', 'InvalidSource'] as const;
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];

export const SOURCE_STATUSES = ['Valid', 'SyntaxErrors', 'CompilationErrors'] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

export const SMELL_STATUSES = ['Open', 'Fixed'] as const;
export type SmellStatus = (typeof SMELL_STATUSES)[number];

export const SUGGESTION_KINDS = ['Automatic', 'Manual'] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export const REFACTORING_STATUSES = ['Pending', 'Applied', 'Rejected', 'Advisory'] as const;
export type RefactoringStatus = (typeof REFACTORING_STATUSES)[number];

/** Validation result stored on a single suggestion. */
export const VALIDATION_STATUSES = ['NotValidated', 'Passed', 'Failed', 'Unavailable'] as const;
export type ValidationStatus = (typeof VALIDATION_STATUSES)[number];

/** Result of one stage in a ValidationReportDto. Show exactly what the backend sent. */
export const VALIDATION_STAGE_STATUSES = ['Passed', 'Failed', 'NotRun', 'Unavailable'] as const;
export type ValidationStageStatus = (typeof VALIDATION_STAGE_STATUSES)[number];

export const FIX_STATUSES = ['Applied', 'Rejected', 'NotApplicable'] as const;
export type FixStatus = (typeof FIX_STATUSES)[number];

export const DIAGNOSTIC_LEVELS = ['Info', 'Warning', 'Error'] as const;
export type DiagnosticLevel = (typeof DIAGNOSTIC_LEVELS)[number];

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

export interface SmellFilter {
  severity?: Severity;
  ruleId?: string;
  autoFixable?: boolean;
}

// ---- Refactoring (RefactoringDtos.cs) -----------------------------------------------------

export interface RefactorRequest {
  mode: RefactorMode;
  smellIds?: number[] | null;
  expectedVersion?: number | null;
  /** Required by apply: the previewHash returned by the preview the user confirmed. */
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
