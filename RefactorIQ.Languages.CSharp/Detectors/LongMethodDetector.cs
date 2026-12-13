using System.Globalization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.Extensions.Options;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Options;
using RefactorIQ.Languages.CSharp.Analysis;

namespace RefactorIQ.Languages.CSharp.Detectors;

/// <summary>RF004 - reports methods whose body has more meaningful lines than the configured limit.</summary>
public sealed class LongMethodDetector(IOptions<AnalysisOptions> options) : ICodeSmellDetector
{
    private readonly int _limit = options.Value.LongMethodMaxLines;

    public RuleDescriptor Rule => new(
        Id: "RF004",
        Name: "Long Method",
        Category: RuleCategory.Complexity,
        Severity: Severity.Medium,
        Description: "A method body is longer than the configured number of meaningful lines.",
        Rationale: "Long methods do several things at once, which makes them hard to read, test and change safely.",
        Suggestion: "Apply Extract Method: move cohesive blocks into well-named private methods.",
        SupportsAutoFix: false,
        DetectionCriteria: "Counts lines of the body that contain at least one token other than a brace. Blank lines, comment-only lines and brace-only lines are ignored.",
        SafetyConditions: [],
        ExampleBefore: "public void Process()\n{\n    // validation, calculation, persistence and logging\n    // all in one 60-line method\n}",
        ExampleAfter: "public void Process()\n{\n    Validate();\n    var total = Calculate();\n    Save(total);\n}",
        Parameters: new Dictionary<string, string> { ["maxLines"] = _limit.ToString(CultureInfo.InvariantCulture) });

    public IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context)
    {
        var smells = new List<DetectedSmell>();
        foreach (var node in context.Root.DescendantNodes())
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            if (MethodLikeDeclaration.TryCreate(node) is not { Body: not null } method)
            {
                continue;
            }

            var lineCount = CountMeaningfulLines(method.Body);
            if (lineCount <= _limit)
            {
                continue;
            }

            var args = new Dictionary<string, string>
            {
                ["name"] = method.Name,
                ["lines"] = lineCount.ToString(CultureInfo.InvariantCulture),
                ["limit"] = _limit.ToString(CultureInfo.InvariantCulture)
            };
            smells.Add(new DetectedSmell(
                node,
                method.NameToken.Span,
                $"Method '{method.Name}' has {args["lines"]} meaningful lines (limit: {args["limit"]}).",
                args,
                FixDecision.Manual));
        }

        return smells;
    }

    /// <summary>A line is meaningful when it holds at least one token that is not a brace.</summary>
    private static int CountMeaningfulLines(SyntaxNode body)
    {
        var lines = new HashSet<int>();
        foreach (var token in body.DescendantTokens())
        {
            if (token.IsKind(SyntaxKind.OpenBraceToken) || token.IsKind(SyntaxKind.CloseBraceToken))
            {
                continue;
            }

            // A token can span several lines (verbatim or raw strings); each of them counts.
            var lineSpan = token.GetLocation().GetLineSpan();
            for (var line = lineSpan.StartLinePosition.Line; line <= lineSpan.EndLinePosition.Line; line++)
            {
                lines.Add(line);
            }
        }

        return lines.Count;
    }
}
