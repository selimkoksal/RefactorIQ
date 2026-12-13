using RefactorIQ.Common.Analysis;

namespace RefactorIQ.Business.Interfaces;

/// <summary>Finds the language module for a language id. The only place that maps an id to a provider.</summary>
public interface ILanguageRegistry
{
    IReadOnlyList<ILanguageProvider> Providers { get; }

    /// <exception cref="RefactorIQ.Common.Errors.UnsupportedLanguageException">No provider is registered for the id.</exception>
    ILanguageProvider GetRequired(string languageId);
}
