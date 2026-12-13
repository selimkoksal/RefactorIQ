using System.Text.Json;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;

namespace RefactorIQ.Business.Mapping;

/// <summary>
/// Converts between database entities, analysis results and the DTOs sent to the client.
/// Entities never leave the Business layer; the API only ever sees DTOs.
/// </summary>
public static class AnalysisMapper
{
    // Display texts are cut to the size of their database columns (CodeSmellConfiguration,
    // RefactoringSuggestionConfiguration). The fix itself is always recomputed from the original code.
    private const int MaxDescriptionLength = 1000;
    private const int MaxSuggestedSnippetLength = 2000;

    public static AnalysisDetailDto ToDetail(Analysis analysis)
    {
        var smells = Ordered(analysis.CodeSmells).Select(ToDto).ToList();

        return new AnalysisDetailDto(
            analysis.Id,
            analysis.FileName,
            analysis.Language,
            analysis.Status.ToString(),
            analysis.SourceStatus.ToString(),
            analysis.SourceHash,
            analysis.LineCount,
            analysis.DurationMs,
            analysis.OriginalCode,
            analysis.RefactoredCode,
            ReadDiagnostics(analysis.DiagnosticsJson),
            smells,
            AppliedCount: analysis.CodeSmells.Count(smell => smell.Status == SmellStatus.Fixed),
            analysis.FollowUpFixCount,
            CanUndo: analysis.CurrentBatch > 0,
            analysis.Version,
            analysis.CreatedAtUtc,
            analysis.UpdatedAtUtc);
    }

    public static CodeSmellDto ToDto(CodeSmell smell) => new(
        smell.Id,
        smell.RuleId,
        smell.RuleName,
        smell.Category.ToString(),
        smell.Severity.ToString(),
        smell.Description,
        JsonSerializer.Deserialize<Dictionary<string, string>>(smell.MessageArgsJson) ?? [],
        smell.StartLine,
        smell.StartColumn,
        smell.EndLine,
        smell.EndColumn,
        smell.Snippet,
        smell.IsAutoFixable,
        smell.NotFixableReason,
        smell.Status.ToString(),
        smell.Suggestions.OrderBy(suggestion => suggestion.Id).Select(ToDto).ToList());

    public static RefactoringSuggestionDto ToDto(RefactoringSuggestion suggestion) => new(
        suggestion.Id,
        suggestion.Kind.ToString(),
        suggestion.Description,
        suggestion.OriginalSnippet,
        suggestion.SuggestedSnippet,
        suggestion.AppliedStatus.ToString(),
        suggestion.ValidationStatus.ToString(),
        suggestion.FailureReason,
        suggestion.AppliedAtUtc);

    public static SourceDiagnosticDto ToDto(SourceDiagnostic diagnostic) => new(
        diagnostic.Code, diagnostic.Message, diagnostic.Level.ToString(), diagnostic.Location.StartLine, diagnostic.Location.StartColumn);

    public static string WriteDiagnostics(IEnumerable<SourceDiagnostic> diagnostics) =>
        JsonSerializer.Serialize(diagnostics.Select(ToDto));

    /// <summary>Builds the entity for a finding together with its suggestion (one aggregate, saved together).</summary>
    public static CodeSmell ToEntity(CodeSmellFinding finding, RuleDescriptor rule, bool sourceCompiles, DateTime nowUtc)
    {
        var smell = new CodeSmell
        {
            RuleId = finding.RuleId,
            RuleName = rule.Name,
            Category = rule.Category,
            Severity = rule.Severity,
            Description = Truncate(finding.Message, MaxDescriptionLength),
            MessageArgsJson = JsonSerializer.Serialize(finding.MessageArgs),
            StartLine = finding.Location.StartLine,
            StartColumn = finding.Location.StartColumn,
            EndLine = finding.Location.EndLine,
            EndColumn = finding.Location.EndColumn,
            SpanStart = finding.Location.SpanStart,
            SpanLength = finding.Location.SpanLength,
            Snippet = finding.Snippet,
            IsAutoFixable = finding.IsAutoFixable,
            NotFixableReason = finding.NotFixableReason,
            Status = SmellStatus.Open,
            CreatedAtUtc = nowUtc
        };

        smell.Suggestions.Add(new RefactoringSuggestion
        {
            Kind = finding.IsAutoFixable ? SuggestionKind.Automatic : SuggestionKind.Manual,
            Description = rule.Suggestion,
            OriginalSnippet = finding.Snippet,
            SuggestedSnippet = finding.SuggestedSnippet is null ? null : Truncate(finding.SuggestedSnippet, MaxSuggestedSnippetLength),
            // "Advisory" = guidance for the developer; there is nothing the tool could apply.
            AppliedStatus = finding.IsAutoFixable ? RefactoringStatus.Pending : RefactoringStatus.Advisory,
            // Without a compiling source nothing can be validated, and the UI must say so.
            ValidationStatus = sourceCompiles ? ValidationStatus.NotValidated : ValidationStatus.Unavailable,
            CreatedAtUtc = nowUtc
        });

        return smell;
    }

    public static IEnumerable<CodeSmell> Ordered(IEnumerable<CodeSmell> smells) =>
        smells.OrderBy(smell => smell.SpanStart).ThenBy(smell => smell.SpanLength).ThenBy(smell => smell.RuleId, StringComparer.Ordinal);

    private static string Truncate(string text, int maxLength) =>
        text.Length <= maxLength ? text : text[..maxLength];

    private static IReadOnlyList<SourceDiagnosticDto> ReadDiagnostics(string? json) =>
        string.IsNullOrEmpty(json) ? [] : JsonSerializer.Deserialize<List<SourceDiagnosticDto>>(json) ?? [];
}
