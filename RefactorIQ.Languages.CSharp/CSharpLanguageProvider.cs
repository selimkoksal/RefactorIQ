using RefactorIQ.Common.Analysis;
using RefactorIQ.Languages.CSharp.Analysis;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring;
using RefactorIQ.Languages.CSharp.Samples;

namespace RefactorIQ.Languages.CSharp;

/// <summary>
/// The C# language module as seen by the rest of the application. Everything behind it uses Roslyn;
/// everything in front of it sees only the language-agnostic ILanguageProvider contract.
/// </summary>
public sealed class CSharpLanguageProvider(
    CSharpCodeAnalyzer analyzer,
    CSharpRefactoringEngine refactorer,
    CSharpCodeValidator validator,
    IEnumerable<ICodeSmellDetector> detectors,
    SampleCatalog samples) : ILanguageProvider
{
    public const string LanguageId = "csharp";

    public LanguageDescriptor Language { get; } = new(LanguageId, "C#", EditorLanguageId: "csharp", FileExtensions: [".cs"]);

    public IReadOnlyList<RuleDescriptor> Rules { get; } =
        detectors.Select(detector => detector.Rule).OrderBy(rule => rule.Id, StringComparer.Ordinal).ToList();

    public IReadOnlyList<CodeSample> Samples => samples.Samples;

    public ICodeAnalyzer Analyzer => analyzer;
    public ICodeRefactorer Refactorer => refactorer;
    public ICodeValidator Validator => validator;
}
