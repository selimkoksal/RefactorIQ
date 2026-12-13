using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Dtos;

namespace RefactorIQ.Business.Services;

/// <summary>Read-only catalogue of what the registered language modules offer: languages, rules and sample files.</summary>
public class RuleCatalogService(ILanguageRegistry languages) : IRuleCatalogService
{
    public IReadOnlyList<LanguageDto> GetLanguages() =>
        languages.Providers
            .Select(provider => provider.Language)
            .Select(language => new LanguageDto(language.Id, language.DisplayName, language.EditorLanguageId, language.FileExtensions))
            .ToList();

    public IReadOnlyList<RuleDto> GetRules(string? languageId)
    {
        var providers = string.IsNullOrWhiteSpace(languageId)
            ? languages.Providers
            : [languages.GetRequired(languageId)];

        return providers.SelectMany(provider => provider.Rules.Select(rule => ToDto(provider.Language.Id, rule))).ToList();
    }

    public IReadOnlyList<CodeSampleDto> GetSamples(string languageId) =>
        languages.GetRequired(languageId).Samples
            .Select(sample => new CodeSampleDto(sample.Name, sample.FileName, sample.Content))
            .ToList();

    private static RuleDto ToDto(string languageId, RuleDescriptor rule) => new(
        rule.Id, languageId, rule.Name, rule.Category.ToString(), rule.Severity.ToString(), rule.Description,
        rule.Rationale, rule.Suggestion, rule.SupportsAutoFix, rule.DetectionCriteria, rule.SafetyConditions,
        rule.ExampleBefore, rule.ExampleAfter, rule.Parameters);
}
