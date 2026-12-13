using System.ComponentModel.DataAnnotations;

namespace RefactorIQ.Common.Dtos;

/// <summary>
/// Mode "all" applies every safe fix to a fixed point; "selected" applies the listed findings.
/// ExpectedVersion makes stale requests fail with 409 instead of overwriting newer state.
/// </summary>
public sealed record RefactorRequest(
    [Required, RegularExpression("^(all|selected)$")] string Mode,
    IReadOnlyList<int>? SmellIds,
    uint? ExpectedVersion,
    string? PreviewHash);

public sealed record UndoRequest(uint? ExpectedVersion);

public sealed record FixResultDto(
    string RuleId,
    int? SmellId,
    int Line,
    string Status,
    string? ReasonCode,
    string? Before,
    string? After,
    int Pass);

/// <summary>Only what the backend really checked. A stage that did not run is reported as "NotRun".</summary>
public sealed record ValidationReportDto(
    string SyntaxValidation,
    string CompilationValidation,
    string SemanticPreconditions,
    IReadOnlyList<SourceDiagnosticDto> Diagnostics);

public sealed record RefactoringPreviewDto(
    string CurrentCode,
    string PreviewCode,
    bool Changed,
    IReadOnlyList<FixResultDto> Fixes,
    int Passes,
    bool ReachedFixedPoint,
    ValidationReportDto Validation,
    uint Version,
    string PreviewHash);

public sealed record RefactoringResultDto(
    AnalysisDetailDto Analysis,
    bool Changed,
    int AppliedCount,
    int RejectedCount,
    IReadOnlyList<FixResultDto> Fixes,
    int Passes,
    bool ReachedFixedPoint,
    ValidationReportDto Validation);
