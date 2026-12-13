using Microsoft.Extensions.Options;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Common.Options;
using RefactorIQ.Languages.CSharp.Detectors;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// Runs every registered detector over one shared analysis context and converts the results
/// into language-agnostic findings. It depends on the ICodeSmellDetector abstraction only:
/// registering another detector extends the analysis without touching this class (Open/Closed).
/// </summary>
public sealed class CSharpCodeAnalyzer(
    IEnumerable<ICodeSmellDetector> detectors,
    CSharpAnalysisContextFactory contextFactory,
    IOptions<AnalysisOptions> options) : ICodeAnalyzer
{
    private readonly IReadOnlyList<ICodeSmellDetector> _detectors = detectors.ToList();
    private readonly int _maxFindings = options.Value.MaxFindings;

    public AnalysisResult Analyze(string source, CancellationToken cancellationToken) =>
        LargeStackRunner.Run(() => AnalyzeCore(source, cancellationToken));

    private AnalysisResult AnalyzeCore(string source, CancellationToken cancellationToken)
    {
        var context = contextFactory.Create(source, cancellationToken);
        var validation = CSharpCodeValidator.Validate(context);

        // Roslyn recovers from syntax errors by guessing; findings on a guessed tree would be unreliable.
        if (!validation.SyntaxValid)
        {
            return new AnalysisResult(SourceStatus.SyntaxErrors, [], validation, false);
        }

        // Sorting makes the result independent of detector registration order (determinism).
        var findings = _detectors
            .SelectMany(detector => detector.Detect(context).Select(smell => ToFinding(detector, smell, context, validation.CompilationValid)))
            .OrderBy(finding => finding.Location.SpanStart)
            .ThenBy(finding => finding.Location.SpanLength)
            .ThenBy(finding => finding.RuleId, StringComparer.Ordinal)
            .ToList();

        var truncated = findings.Count > _maxFindings;
        var status = validation.CompilationValid ? SourceStatus.Valid : SourceStatus.CompilationErrors;
        return new AnalysisResult(status, truncated ? findings.Take(_maxFindings).ToList() : findings, validation, truncated);
    }

    private static CodeSmellFinding ToFinding(ICodeSmellDetector detector, DetectedSmell smell, CSharpAnalysisContext context, bool compiles)
    {
        var isSafe = smell.Fix.Safety == FixSafety.Safe;

        // A fix that would be safe is still withheld when the file does not compile,
        // because the result could not be validated afterwards.
        var isAutoFixable = isSafe && compiles;
        var reason = isSafe ? (compiles ? null : ReasonCodes.SourceHasCompilationErrors) : smell.Fix.ReasonCode;

        return new CodeSmellFinding(
            detector.Rule.Id,
            RoslynMapper.ToLocation(context.Tree, smell.Span),
            RoslynMapper.ToSnippet(context.Tree, smell.Span),
            smell.Message,
            smell.MessageArgs,
            isAutoFixable,
            reason,
            isAutoFixable ? smell.SuggestedText : null);
    }
}
