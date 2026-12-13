using System.ComponentModel.DataAnnotations;

namespace RefactorIQ.Common.Dtos;

public sealed record CreateAnalysisRequest(
    [Required, StringLength(32)] string Language,
    [StringLength(200)] string? FileName,
    [Required] string SourceCode);

public sealed record AnalysisQuery(int Page = 1, int PageSize = 20, string? Search = null);

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount);

public sealed record AnalysisSummaryDto(
    int Id,
    string FileName,
    string Language,
    string Status,
    string SourceStatus,
    int LineCount,
    int SmellCount,
    int AutoFixableCount,
    int AppliedCount,
    bool HasRefactoredCode,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record SourceDiagnosticDto(string Code, string Message, string Level, int Line, int Column);

public sealed record RefactoringSuggestionDto(
    int Id,
    string Kind,
    string Description,
    string? OriginalSnippet,
    string? SuggestedSnippet,
    string AppliedStatus,
    string ValidationStatus,
    string? FailureReason,
    DateTime? AppliedAtUtc);

public sealed record CodeSmellDto(
    int Id,
    string RuleId,
    string RuleName,
    string Category,
    string Severity,
    string Description,
    IReadOnlyDictionary<string, string> MessageArgs,
    int StartLine,
    int StartColumn,
    int EndLine,
    int EndColumn,
    string Snippet,
    bool IsAutoFixable,
    string? NotFixableReason,
    string Status,
    IReadOnlyList<RefactoringSuggestionDto> Suggestions);

public sealed record AnalysisDetailDto(
    int Id,
    string FileName,
    string Language,
    string Status,
    string SourceStatus,
    string SourceHash,
    int LineCount,
    long DurationMs,
    string OriginalCode,
    string? RefactoredCode,
    IReadOnlyList<SourceDiagnosticDto> Diagnostics,
    IReadOnlyList<CodeSmellDto> Smells,
    int AppliedCount,
    int FollowUpFixCount,
    bool CanUndo,
    uint Version,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record SmellFilter(string? Severity = null, string? RuleId = null, bool? AutoFixable = null);

public sealed record FileDownload(string FileName, string ContentType, string Content);
