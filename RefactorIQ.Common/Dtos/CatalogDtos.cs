namespace RefactorIQ.Common.Dtos;

public sealed record LanguageDto(string Id, string DisplayName, string EditorLanguageId, IReadOnlyList<string> FileExtensions);

public sealed record CodeSampleDto(string Name, string FileName, string Content);

public sealed record RuleDto(
    string Id,
    string Language,
    string Name,
    string Category,
    string Severity,
    string Description,
    string Rationale,
    string Suggestion,
    bool SupportsAutoFix,
    string DetectionCriteria,
    IReadOnlyList<string> SafetyConditions,
    string ExampleBefore,
    string ExampleAfter,
    IReadOnlyDictionary<string, string> Parameters);
