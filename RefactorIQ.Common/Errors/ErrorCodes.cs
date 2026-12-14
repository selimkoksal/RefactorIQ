namespace RefactorIQ.Common.Errors;

/// <summary>
/// Stable machine-readable error codes returned in ProblemDetails. The UI translates them (errors.&lt;code&gt;),
/// so the backend never needs to know the user's interface language.
/// </summary>
public static class ErrorCodes
{
    public const string ValidationFailed = "validation.failed";
    public const string InvalidCredentials = "auth.invalid_credentials";
    public const string AccountDisabled = "auth.account_disabled";
    public const string UserNameTaken = "auth.username_taken";
    public const string EmailTaken = "auth.email_taken";
    public const string Unauthenticated = "auth.unauthenticated";
    public const string Forbidden = "auth.forbidden";

    public const string LanguageUnsupported = "language.unsupported";

    public const string AnalysisNotFound = "analysis.not_found";
    public const string SourceEmpty = "analysis.source_empty";
    public const string SourceTooLarge = "analysis.source_too_large";
    public const string AnalysisTimeout = "analysis.timeout";
    public const string SourceTooComplex = "analysis.too_complex";
    public const string AnalysisBusy = "analysis.busy";
    public const string InvalidFileName = "analysis.invalid_file_name";

    public const string RefactoringUnavailable = "refactoring.unavailable";
    public const string InvalidSelection = "refactoring.invalid_selection";
    public const string NothingToUndo = "refactoring.nothing_to_undo";
    public const string NoRefactoredCode = "refactoring.no_refactored_code";
    public const string StalePreview = "refactoring.stale_preview";

    public const string ConcurrencyConflict = "concurrency.conflict";
    public const string RouteNotFound = "server.not_found";
    public const string Unexpected = "server.unexpected";
}

/// <summary>
/// Reason codes explaining why a fix was not offered, was rejected, or was rolled back.
/// Translated by the UI as reasons.&lt;code&gt;.
/// </summary>
public static class ReasonCodes
{
    public const string ManualRefactoringRequired = "ManualRefactoringRequired";
    public const string NullableOperand = "NullableOperand";
    public const string DynamicOperand = "DynamicOperand";
    public const string UserDefinedOperator = "UserDefinedOperator";
    public const string ImplicitConversion = "ImplicitConversion";
    public const string ReturnTypeNotBoolean = "ReturnTypeNotBoolean";
    public const string InsideExpressionTree = "InsideExpressionTree";
    public const string ContainsCommentOrDirective = "ContainsCommentOrDirective";
    public const string CallerArgumentExpression = "CallerArgumentExpression";
    public const string OperandTypeUnresolved = "OperandTypeUnresolved";
    public const string InitializerHasSideEffects = "InitializerHasSideEffects";
    public const string ResourceLifetime = "ResourceLifetime";
    public const string NeedsEnclosingBlock = "NeedsEnclosingBlock";
    public const string NameConflictInScope = "NameConflictInScope";
    public const string CastChangesMeaning = "CastChangesMeaning";
    public const string AffectsOtherFiles = "AffectsOtherFiles";
    public const string SourceHasSyntaxErrors = "SourceHasSyntaxErrors";
    public const string SourceHasCompilationErrors = "SourceHasCompilationErrors";
    public const string TargetNotFound = "TargetNotFound";
    public const string NoLongerApplicable = "NoLongerApplicable";
    public const string StructuralValidationFailed = "StructuralValidationFailed";
    public const string SemanticMismatch = "SemanticMismatch";
    public const string CompilationValidationFailed = "CompilationValidationFailed";
}
