using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Options;
using RefactorIQ.Languages.CSharp;

namespace RefactorIQ.Tests.Support;

/// <summary>
/// Builds the real C# language module through its own DI registration, exactly as the application does.
/// Tests therefore exercise the production wiring, not hand-assembled objects.
/// </summary>
internal static class CSharpTestHost
{
    private static readonly Lazy<ILanguageProvider> Shared = new(() => CreateProvider());

    /// <summary>Provider with default options, shared by all tests (it is stateless).</summary>
    public static ILanguageProvider Provider => Shared.Value;

    public static ILanguageProvider CreateProvider(
        Action<AnalysisOptions>? configureOptions = null,
        Action<IServiceCollection>? configureServices = null)
    {
        var services = new ServiceCollection();
        services.AddCSharpLanguage();
        if (configureOptions is not null)
        {
            services.Configure(configureOptions);
        }

        configureServices?.Invoke(services);
        return services.BuildServiceProvider(validateScopes: true).GetRequiredService<ILanguageProvider>();
    }

    public static AnalysisResult Analyze(string source) =>
        Provider.Analyzer.Analyze(source, CancellationToken.None);

    public static IReadOnlyList<CodeSmellFinding> FindingsOf(string source, string ruleId) =>
        Analyze(source).Findings.Where(finding => finding.RuleId == ruleId).ToList();

    /// <summary>"Apply all safe fixes" - runs to a fixed point.</summary>
    public static RefactoringOutcome RefactorAll(string source) =>
        Provider.Refactorer.Refactor(new RefactoringRequest(source, null), CancellationToken.None);

    /// <summary>Applies only the given findings (single pass).</summary>
    public static RefactoringOutcome RefactorSelected(string source, params CodeSmellFinding[] findings) =>
        Provider.Refactorer.Refactor(
            new RefactoringRequest(source, findings
                .Select(finding => new FixTarget(finding.RuleId, finding.Location.SpanStart, finding.Location.SpanLength))
                .ToList()),
            CancellationToken.None);

    /// <summary>Wraps statements in a compilable class so tests can focus on the interesting lines.</summary>
    public static string InMethod(string body, string returnType = "bool", string parameters = "bool flag, bool other") =>
        $$"""
        public class Sample
        {
            public {{returnType}} Run({{parameters}})
            {
                {{body}}
            }
        }
        """;
}
