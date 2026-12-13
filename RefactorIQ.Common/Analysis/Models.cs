using RefactorIQ.Common.Enums;

namespace RefactorIQ.Common.Analysis;

// Language-agnostic models shared by every language provider.
// Nothing here may reference a parser or compiler library (Roslyn, JavaParser, ...).

/// <summary>Position of a finding. Lines and columns are 1-based; the span is a 0-based character range.</summary>
public sealed record SourceLocation(int StartLine, int StartColumn, int EndLine, int EndColumn, int SpanStart, int SpanLength);

/// <summary>Describes a supported programming language and how the editor should treat it.</summary>
public sealed record LanguageDescriptor(string Id, string DisplayName, string EditorLanguageId, IReadOnlyList<string> FileExtensions);

/// <summary>Static description of a rule, shown in the rule catalog.</summary>
public sealed record RuleDescriptor(
    string Id,
    string Name,
    RuleCategory Category,
    Severity Severity,
    string Description,
    string Rationale,
    string Suggestion,
    bool SupportsAutoFix,
    string DetectionCriteria,
    IReadOnlyList<string> SafetyConditions,
    string ExampleBefore,
    string ExampleAfter,
    IReadOnlyDictionary<string, string> Parameters);

/// <summary>One detected code smell, expressed without any compiler-specific type.</summary>
public sealed record CodeSmellFinding(
    string RuleId,
    SourceLocation Location,
    string Snippet,
    string Message,
    IReadOnlyDictionary<string, string> MessageArgs,
    bool IsAutoFixable,
    string? NotFixableReason,
    string? SuggestedSnippet);

public sealed record SourceDiagnostic(string Code, string Message, DiagnosticLevel Level, SourceLocation Location);

/// <summary>What the syntax and compilation checks said about a piece of source code.</summary>
public sealed record ValidationReport(bool SyntaxValid, bool CompilationValid, IReadOnlyList<SourceDiagnostic> Diagnostics);

public sealed record AnalysisResult(SourceStatus Status, IReadOnlyList<CodeSmellFinding> Findings, ValidationReport Validation, bool Truncated);

/// <summary>Addresses one finding in the source that is passed to the refactorer.</summary>
public sealed record FixTarget(string RuleId, int SpanStart, int SpanLength);

/// <summary>Targets == null means "apply every safe fix until nothing is left" (fixed point).</summary>
public sealed record RefactoringRequest(string Source, IReadOnlyCollection<FixTarget>? Targets);

/// <summary>What happened to one attempted fix. Pass 1 fixes map to findings; later passes are follow-up fixes.</summary>
public sealed record FixResult(
    string RuleId,
    int SpanStart,
    int SpanLength,
    int Line,
    FixStatus Status,
    string? ReasonCode,
    string? Before,
    string? After,
    int Pass);

public sealed record RefactoringOutcome(
    string RefactoredSource,
    bool Changed,
    IReadOnlyList<FixResult> Fixes,
    int Passes,
    bool ReachedFixedPoint,
    ValidationReport Validation);

public sealed record CodeSample(string Name, string FileName, string Content);
