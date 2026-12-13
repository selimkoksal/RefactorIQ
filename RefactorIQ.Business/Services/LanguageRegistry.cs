using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.Business.Services;

/// <summary>
/// Receives every registered language module from the DI container and looks them up by id.
/// There is no "if (language == ...)" anywhere: supporting a new language means registering
/// one more ILanguageProvider - this class and all services stay unchanged (Open/Closed).
/// </summary>
public sealed class LanguageRegistry : ILanguageRegistry
{
    private readonly Dictionary<string, ILanguageProvider> _providersById;

    public LanguageRegistry(IEnumerable<ILanguageProvider> providers)
    {
        Providers = providers.OrderBy(provider => provider.Language.Id, StringComparer.Ordinal).ToList();
        _providersById = Providers.ToDictionary(provider => provider.Language.Id, StringComparer.OrdinalIgnoreCase);
    }

    public IReadOnlyList<ILanguageProvider> Providers { get; }

    public ILanguageProvider GetRequired(string languageId) =>
        !string.IsNullOrWhiteSpace(languageId) && _providersById.TryGetValue(languageId.Trim(), out var provider)
            ? provider
            : throw new UnsupportedLanguageException(languageId ?? string.Empty);
}
