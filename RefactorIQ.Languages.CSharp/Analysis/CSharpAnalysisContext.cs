using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// Everything Roslyn knows about one version of the source: syntax tree, compilation and semantic model.
/// It is created once per source version and shared by all detectors, so the code is parsed only once.
/// The context is immutable; a changed source gets a new context (never reuse nodes from an old one).
/// </summary>
public sealed class CSharpAnalysisContext
{
    private readonly Lazy<IReadOnlyList<Diagnostic>> _compilationErrors;

    internal CSharpAnalysisContext(SyntaxTree tree, CSharpCompilation compilation, CancellationToken cancellationToken)
    {
        Tree = tree;
        Compilation = compilation;
        CancellationToken = cancellationToken;
        Root = (CompilationUnitSyntax)tree.GetRoot(cancellationToken);
        Model = compilation.GetSemanticModel(tree);
        SyntaxErrors = tree.GetDiagnostics(cancellationToken).Where(IsError).ToList();
        _compilationErrors = new Lazy<IReadOnlyList<Diagnostic>>(() => compilation
            .GetDiagnostics(cancellationToken)
            .Where(IsError)
            .OrderBy(diagnostic => diagnostic.Location.SourceSpan.Start)
            .ThenBy(diagnostic => diagnostic.Id, StringComparer.Ordinal)
            .ToList());
    }

    public SyntaxTree Tree { get; }
    public CompilationUnitSyntax Root { get; }
    public CSharpCompilation Compilation { get; }

    /// <summary>Answers "what does this code mean?": types, symbols, conversions, overloads.</summary>
    public SemanticModel Model { get; }

    public CancellationToken CancellationToken { get; }

    public IReadOnlyList<Diagnostic> SyntaxErrors { get; }

    /// <summary>Error diagnostics of the whole compilation. Computed lazily because it is the expensive part.</summary>
    public IReadOnlyList<Diagnostic> CompilationErrors => _compilationErrors.Value;

    public bool HasSyntaxErrors => SyntaxErrors.Count > 0;

    private static bool IsError(Diagnostic diagnostic) => diagnostic.Severity == DiagnosticSeverity.Error;
}
