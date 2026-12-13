namespace RefactorIQ.Common.Enums;

/// <summary>Application roles used for role-based authorization.</summary>
public enum UserRole { User, Admin }

/// <summary>How serious a finding is. A documented heuristic, not an absolute quality measure.</summary>
public enum Severity { Info, Low, Medium, High }

/// <summary>Groups rules by the quality attribute they protect.</summary>
public enum RuleCategory { Redundancy, Complexity, Maintainability }

/// <summary>Outcome of processing a submitted source file.</summary>
public enum AnalysisStatus { Completed, InvalidSource }

/// <summary>What the compiler front end said about the submitted source.</summary>
public enum SourceStatus { Valid, SyntaxErrors, CompilationErrors }

/// <summary>Whether a detected smell is still present in the current code.</summary>
public enum SmellStatus { Open, Fixed }

/// <summary>Automatic = the tool can rewrite the code; Manual = advice for the developer.</summary>
public enum SuggestionKind { Automatic, Manual }

/// <summary>Lifecycle of a refactoring suggestion.</summary>
public enum RefactoringStatus { Pending, Applied, Rejected, Advisory }

/// <summary>Result of the safety validation that ran for a suggestion.</summary>
public enum ValidationStatus { NotValidated, Passed, Failed, Unavailable }

/// <summary>Result of one attempted fix inside the refactoring engine.</summary>
public enum FixStatus { Applied, Rejected, NotApplicable }

/// <summary>Severity of a compiler diagnostic.</summary>
public enum DiagnosticLevel { Info, Warning, Error }

/// <summary>Which version of the code a download refers to.</summary>
public enum CodeVersion { Original, Refactored }

/// <summary>Events written to the audit log.</summary>
public enum AuditAction
{
    UserRegistered,
    LoginSucceeded,
    LoginFailed,
    AnalysisStarted,
    AnalysisCompleted,
    AnalysisFailed,
    RefactoringRequested,
    RefactoringApplied,
    RefactoringRejected,
    RefactoringUndone,
    ValidationFailed,
    AnalysisDeleted,
    UnauthorizedAccess,
    ApplicationError
}
