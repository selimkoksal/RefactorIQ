using RefactorIQ.Common.Analysis;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// Syntax and compilation validation based on real Roslyn diagnostics.
/// "Compiles" means "the compiler front end reports no errors" - the code is never run.
/// </summary>
public sealed class CSharpCodeValidator(CSharpAnalysisContextFactory contextFactory) : ICodeValidator
{
    private const int MaxReportedDiagnostics = 50;

    public ValidationReport Validate(string source, CancellationToken cancellationToken) =>
        LargeStackRunner.Run(() => Validate(contextFactory.Create(source, cancellationToken)));

    internal static ValidationReport Validate(CSharpAnalysisContext context)
    {
        if (context.HasSyntaxErrors)
        {
            // Compilation of syntactically broken code is meaningless, so it is reported as not valid.
            return new ValidationReport(false, false, Map(context.SyntaxErrors));
        }

        var compilationErrors = context.CompilationErrors;
        return new ValidationReport(true, compilationErrors.Count == 0, Map(compilationErrors));
    }

    private static List<SourceDiagnostic> Map(IEnumerable<Microsoft.CodeAnalysis.Diagnostic> diagnostics) =>
        diagnostics.Take(MaxReportedDiagnostics).Select(RoslynMapper.ToDiagnostic).ToList();
}
