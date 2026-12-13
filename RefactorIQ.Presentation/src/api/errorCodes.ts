/*
 * Mirror of RefactorIQ.Common/Errors/ErrorCodes.cs — the `code` of a ProblemDetails response.
 * Use these constants instead of string literals when a page reacts to a specific error.
 * Every code has a translation in i18n/locales/<lang>/errors.json (nested by the dots).
 */
export const ErrorCodes = {
  validationFailed: 'validation.failed',
  invalidCredentials: 'auth.invalid_credentials',
  accountDisabled: 'auth.account_disabled',
  userNameTaken: 'auth.username_taken',
  emailTaken: 'auth.email_taken',
  unauthenticated: 'auth.unauthenticated',
  forbidden: 'auth.forbidden',

  languageUnsupported: 'language.unsupported',

  analysisNotFound: 'analysis.not_found',
  sourceEmpty: 'analysis.source_empty',
  sourceTooLarge: 'analysis.source_too_large',
  analysisTimeout: 'analysis.timeout',
  sourceTooComplex: 'analysis.too_complex',
  analysisBusy: 'analysis.busy',
  invalidFileName: 'analysis.invalid_file_name',

  refactoringUnavailable: 'refactoring.unavailable',
  invalidSelection: 'refactoring.invalid_selection',
  nothingToUndo: 'refactoring.nothing_to_undo',
  noRefactoredCode: 'refactoring.no_refactored_code',
  stalePreview: 'refactoring.stale_preview',

  concurrencyConflict: 'concurrency.conflict',
  unexpected: 'server.unexpected',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
