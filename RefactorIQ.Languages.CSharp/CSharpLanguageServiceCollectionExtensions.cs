using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Languages.CSharp.Analysis;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring;
using RefactorIQ.Languages.CSharp.Samples;

namespace RefactorIQ.Languages.CSharp;

public static class CSharpLanguageServiceCollectionExtensions
{
    /// <summary>
    /// Registers the C# language module. Adding a rule means adding one line here;
    /// the analyzer and the engine receive it automatically through IEnumerable injection.
    /// Everything is a singleton because none of these classes keeps per-request state.
    /// </summary>
    public static IServiceCollection AddCSharpLanguage(this IServiceCollection services)
    {
        services.AddOptions();
        services.AddSingleton<MetadataReferenceProvider>();
        services.AddSingleton<CSharpAnalysisContextFactory>();
        services.AddSingleton<SampleCatalog>();

        // Rules with an automatic fix.
        services.AddRefactoringRule<RedundantBooleanComparisonRule>();
        services.AddRefactoringRule<RedundantIfElseRule>();
        services.AddRefactoringRule<DoubleNegationRule>();
        services.AddRefactoringRule<UnusedLocalVariableRule>();
        services.AddRefactoringRule<RedundantElseRule>();
        services.AddRefactoringRule<RedundantCastRule>();
        services.AddRefactoringRule<UnusedUsingDirectiveRule>();
        services.AddRefactoringRule<RedundantParenthesesRule>();

        // Detection-only rules.
        services.AddSingleton<ICodeSmellDetector, LongMethodDetector>();
        services.AddSingleton<ICodeSmellDetector, LongParameterListDetector>();
        services.AddSingleton<ICodeSmellDetector, MagicNumberDetector>();
        services.AddSingleton<ICodeSmellDetector, DeepNestingDetector>();

        services.AddSingleton<CSharpCodeValidator>();
        services.AddSingleton<CSharpCodeAnalyzer>();
        services.AddSingleton<CSharpRefactoringEngine>();
        services.AddSingleton<ILanguageProvider, CSharpLanguageProvider>();
        return services;
    }

    /// <summary>A fixable rule is one object seen through two interfaces: as a detector and as a refactoring rule.</summary>
    public static IServiceCollection AddRefactoringRule<TRule>(this IServiceCollection services)
        where TRule : class, IRefactoringRule
    {
        services.AddSingleton<TRule>();
        services.AddSingleton<ICodeSmellDetector>(provider => provider.GetRequiredService<TRule>());
        services.AddSingleton<IRefactoringRule>(provider => provider.GetRequiredService<TRule>());
        return services;
    }
}
