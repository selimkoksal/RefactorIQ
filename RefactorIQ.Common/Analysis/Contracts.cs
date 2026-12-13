namespace RefactorIQ.Common.Analysis;

// The contracts every language module implements. Business code depends only on these
// (Dependency Inversion); the C# module implements them with Roslyn.
// They are separate interfaces (Interface Segregation): a caller that only validates
// does not depend on analysis or refactoring.

/// <summary>Finds code smells in source code.</summary>
public interface ICodeAnalyzer
{
    AnalysisResult Analyze(string source, CancellationToken cancellationToken);
}

/// <summary>Applies automatic refactorings. Must be deterministic and idempotent.</summary>
public interface ICodeRefactorer
{
    RefactoringOutcome Refactor(RefactoringRequest request, CancellationToken cancellationToken);
}

/// <summary>Checks that source code is syntactically valid and compiles, without executing it.</summary>
public interface ICodeValidator
{
    ValidationReport Validate(string source, CancellationToken cancellationToken);
}

/// <summary>
/// A pluggable programming-language module. Adding a language means adding one implementation
/// of this interface and registering it; no core service changes.
/// </summary>
public interface ILanguageProvider
{
    LanguageDescriptor Language { get; }
    IReadOnlyList<RuleDescriptor> Rules { get; }
    IReadOnlyList<CodeSample> Samples { get; }
    ICodeAnalyzer Analyzer { get; }
    ICodeRefactorer Refactorer { get; }
    ICodeValidator Validator { get; }
}
