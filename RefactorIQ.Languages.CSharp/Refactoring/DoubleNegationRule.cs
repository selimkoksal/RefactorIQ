using System.Globalization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>RF003 - <c>!!flag</c> becomes <c>flag</c>; an odd chain such as <c>!!!flag</c> becomes <c>!flag</c>.</summary>
public sealed class DoubleNegationRule : RefactoringRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        Id: "RF003",
        Name: "Double Negation",
        Category: RuleCategory.Redundancy,
        Severity: Severity.Low,
        Description: "A boolean expression is negated two or more times in a row.",
        Rationale: "Two negations cancel each other out. The reader has to undo them mentally to see the real condition.",
        Suggestion: "Remove the negations in pairs.",
        SupportsAutoFix: true,
        DetectionCriteria: "A chain of two or more '!' operators, also when separated by parentheses such as !(!x). The whole chain is reported once.",
        SafetyConditions:
        [
            "Every '!' in the chain is the built-in bool operator, not a user-defined one.",
            "The innermost operand has exactly the type bool (not bool?, not dynamic).",
            "The expression is not inside an expression tree or LINQ query.",
            "The expression is not captured by a [CallerArgumentExpression] parameter.",
            "No comment or preprocessor directive lies inside the expression."
        ],
        ExampleBefore: "return !!isValid;",
        ExampleAfter: "return isValid;",
        Parameters: new Dictionary<string, string>());

    public override bool IsMatch(SyntaxNode node) =>
        node is PrefixUnaryExpressionSyntax negation
        && negation.IsKind(SyntaxKind.LogicalNotExpression)
        && !IsOperandOfNegation(negation) // only the outermost '!' represents the chain
        && ReadChain(negation).Count >= 2;

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var outermost = (PrefixUnaryExpressionSyntax)node;
        var chain = ReadChain(outermost);

        var operandCheck = BooleanExpressions.CheckPlainBoolean(chain.Operand, model, cancellationToken);
        if (operandCheck.Safety != FixSafety.Safe)
        {
            return operandCheck;
        }

        if (chain.Negations.Any(negation => !BooleanExpressions.IsBuiltInOperator(negation, model, cancellationToken)))
        {
            return FixDecision.Unsafe(ReasonCodes.UserDefinedOperator);
        }

        if (SyntaxGuards.HasInteriorCommentOrDirective(outermost))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        if (SyntaxGuards.IsInsideExpressionTree(outermost, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.InsideExpressionTree);
        }

        return SyntaxGuards.IsObservedByCallerArgumentExpression(outermost, model, cancellationToken)
            ? FixDecision.Unsafe(ReasonCodes.CallerArgumentExpression)
            : FixDecision.Safe;
    }

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model)
    {
        var outermost = (PrefixUnaryExpressionSyntax)node;
        var chain = ReadChain(outermost);

        // An even number of negations leaves the operand; an odd number leaves exactly one negation.
        ExpressionSyntax replacement = chain.Count % 2 == 0
            ? BooleanExpressions.UnwrapWhereRedundant(chain.Operand, outermost).WithoutTrivia()
            : BooleanExpressions.Not(chain.Operand.WithoutTrivia());

        return replacement.WithLeadingTrivia(outermost.GetLeadingTrivia()).WithTrailingTrivia(outermost.GetTrailingTrivia());
    }

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node)
    {
        var count = ReadChain((PrefixUnaryExpressionSyntax)node).Count.ToString(CultureInfo.InvariantCulture);
        return ("Double negation cancels itself out.", new Dictionary<string, string> { ["count"] = count });
    }

    private static bool IsOperandOfNegation(PrefixUnaryExpressionSyntax negation)
    {
        var parent = negation.Parent;
        while (parent is ParenthesizedExpressionSyntax)
        {
            parent = parent.Parent;
        }

        return parent is PrefixUnaryExpressionSyntax outer && outer.IsKind(SyntaxKind.LogicalNotExpression);
    }

    /// <summary>Follows the chain of '!' operators (through parentheses) down to the operand they finally apply to.</summary>
    private static NegationChain ReadChain(PrefixUnaryExpressionSyntax outermost)
    {
        var negations = new List<PrefixUnaryExpressionSyntax>();
        ExpressionSyntax current = outermost;

        while (BooleanExpressions.StripParentheses(current) is PrefixUnaryExpressionSyntax negation
               && negation.IsKind(SyntaxKind.LogicalNotExpression))
        {
            negations.Add(negation);
            current = negation.Operand;
        }

        return new NegationChain(negations, current);
    }

    private sealed record NegationChain(IReadOnlyList<PrefixUnaryExpressionSyntax> Negations, ExpressionSyntax Operand)
    {
        public int Count => Negations.Count;
    }
}
