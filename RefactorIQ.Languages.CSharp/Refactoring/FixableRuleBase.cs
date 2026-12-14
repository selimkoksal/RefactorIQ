using Microsoft.CodeAnalysis;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Languages.CSharp.Analysis;
using RefactorIQ.Languages.CSharp.Detectors;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// Template Method: the detection loop is identical for every fixable rule, so it lives here once (DRY).
/// A concrete rule only supplies the rule-specific steps and the message.
/// </summary>
public abstract class FixableRuleBase : IRefactoringRule
{
    public abstract RuleDescriptor Rule { get; }

    public abstract bool IsMatch(SyntaxNode node);

    public abstract FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken);

    public abstract CodeEdit CreateEdit(SyntaxNode node, SemanticModel model);

    protected abstract (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node);

    /// <summary>
    /// Some smells cannot be recognised from the shape of the code alone ("is this variable ever used?").
    /// Such rules answer that question here with the semantic model; nodes that fail are not reported at all.
    /// </summary>
    protected virtual bool IsSmell(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken) => true;

    public IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context)
    {
        var smells = new List<DetectedSmell>();
        foreach (var node in context.Root.DescendantNodes().Where(IsMatch))
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            if (!IsSmell(node, context.Model, context.CancellationToken))
            {
                continue;
            }

            var decision = Evaluate(node, context.Model, context.CancellationToken);
            var (message, args) = Describe(node);
            var suggestedText = decision.Safety == FixSafety.Safe
                ? CreateEdit(node, context.Model).DisplayText
                : null;
            smells.Add(new DetectedSmell(node, node.Span, message, args, decision, suggestedText));
        }

        return smells;
    }
}
