using Microsoft.CodeAnalysis;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Languages.CSharp.Analysis;
using RefactorIQ.Languages.CSharp.Detectors;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// Template Method: the detection loop is identical for every fixable rule, so it lives here once (DRY).
/// A concrete rule only supplies the three rule-specific steps and the message.
/// </summary>
public abstract class RefactoringRuleBase : IRefactoringRule
{
    public abstract RuleDescriptor Rule { get; }

    public abstract bool IsMatch(SyntaxNode node);

    public abstract FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken);

    public abstract SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model);

    protected abstract (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node);

    public IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context)
    {
        var smells = new List<DetectedSmell>();
        foreach (var node in context.Root.DescendantNodes().Where(IsMatch))
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            var decision = Evaluate(node, context.Model, context.CancellationToken);
            if (decision.Safety == FixSafety.NotApplicable)
            {
                continue;
            }

            var (message, args) = Describe(node);
            var suggestedText = decision.Safety == FixSafety.Safe
                ? CreateReplacement(node, context.Model).ToString()
                : null;
            smells.Add(new DetectedSmell(node, node.Span, message, args, decision, suggestedText));
        }

        return smells;
    }
}
