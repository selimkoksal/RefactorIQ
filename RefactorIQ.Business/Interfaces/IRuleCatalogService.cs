using RefactorIQ.Common.Dtos;

namespace RefactorIQ.Business.Interfaces;

public interface IRuleCatalogService
{
    IReadOnlyList<LanguageDto> GetLanguages();

    /// <summary>Rules of one language, or of every registered language when <paramref name="languageId"/> is empty.</summary>
    IReadOnlyList<RuleDto> GetRules(string? languageId);

    IReadOnlyList<CodeSampleDto> GetSamples(string languageId);
}
