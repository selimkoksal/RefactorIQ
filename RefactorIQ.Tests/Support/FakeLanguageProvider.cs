using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.Tests.Support;

/// <summary>
/// A second "programming language" written in a few lines and without Roslyn.
/// It reports every line that contains the word TODO. Tests plug it into the real application to prove
/// that a new language needs no change in Business, DataAccess, Data, the database schema or the API.
/// </summary>
internal sealed class FakeLanguageProvider : ILanguageProvider, ICodeAnalyzer, ICodeRefactorer, ICodeValidator
{
    public const string LanguageId = "fake";
    public const string RuleId = "FK001";

    private static readonly ValidationReport Valid = new(SyntaxValid: true, CompilationValid: true, Diagnostics: []);

    public LanguageDescriptor Language { get; } = new(LanguageId, "Fake Language", "plaintext", [".fk"]);

    public IReadOnlyList<RuleDescriptor> Rules { get; } =
    [
        new RuleDescriptor(
            RuleId, "Todo Marker", RuleCategory.Maintainability, Severity.Info, "A line contains a TODO marker.",
            "Unfinished work should be tracked.", "Finish the work or create a ticket.", SupportsAutoFix: false,
            "Lines that contain the text TODO.", [], "x TODO", "x", new Dictionary<string, string>())
    ];

    public IReadOnlyList<CodeSample> Samples { get; } = [new CodeSample("Todo", "Todo.fk", "first line\nsecond TODO line\n")];

    public ICodeAnalyzer Analyzer => this;

    public ICodeRefactorer Refactorer => this;

    public ICodeValidator Validator => this;

    public AnalysisResult Analyze(string source, CancellationToken cancellationToken)
    {
        var findings = new List<CodeSmellFinding>();
        var lineStart = 0;
        var lines = source.Split('\n');
        for (var index = 0; index < lines.Length; index++)
        {
            var column = lines[index].IndexOf("TODO", StringComparison.Ordinal);
            if (column >= 0)
            {
                var location = new SourceLocation(index + 1, column + 1, index + 1, column + 5, lineStart + column, 4);
                findings.Add(new CodeSmellFinding(
                    RuleId, location, "TODO", "A line contains a TODO marker.", new Dictionary<string, string>(),
                    IsAutoFixable: false, NotFixableReason: ReasonCodes.ManualRefactoringRequired, SuggestedSnippet: null));
            }

            lineStart += lines[index].Length + 1;
        }

        return new AnalysisResult(SourceStatus.Valid, findings, Valid, Truncated: false);
    }

    public RefactoringOutcome Refactor(RefactoringRequest request, CancellationToken cancellationToken) =>
        new(request.Source, Changed: false, Fixes: [], Passes: 0, ReachedFixedPoint: true, Valid);

    public ValidationReport Validate(string source, CancellationToken cancellationToken) => Valid;
}
