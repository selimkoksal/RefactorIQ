using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// RF012 - <c>return (total);</c> becomes <c>return total;</c>.
/// Deliberately conservative: parentheses that make operator precedence visible, as in <c>(a * b) + c</c>,
/// are a style choice and are never reported.
/// </summary>
public sealed class RedundantParenthesesRule : RefactoringRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        Id: "RF012",
        Name: "Redundant Parentheses",
        Category: RuleCategory.Redundancy,
        Severity: Severity.Low,
        Description: "Parentheses around an expression that no operator competes with.",
        Rationale: "Parentheses promise that grouping matters. When it does not, the reader looks for a reason that is not there.",
        Suggestion: "Remove the parentheses. Keep the ones that make operator precedence visible.",
        SupportsAutoFix: true,
        DetectionCriteria: "A parenthesised expression that (1) directly wraps another parenthesised expression, (2) wraps a name, literal, member access, call or element access, or (3) is the whole expression of a return, throw, initializer, assignment, argument, expression body or if/while/do condition. Parentheses around operands of other operators are not reported.",
        SafetyConditions:
        [
            "The code without the parentheses parses back to exactly the same tree, so precedence and evaluation order are unchanged.",
            "The expression keeps its type and its converted type, and every name binds to the same symbol and overload.",
            "No comment or preprocessor directive sits next to the parentheses.",
            "The expression is not part of an expression tree or LINQ query.",
            "The expression is not captured by a [CallerArgumentExpression] parameter."
        ],
        ExampleBefore: "var total = (price);\nreturn ((total * quantity));",
        ExampleAfter: "var total = price;\nreturn total * quantity;",
        Parameters: new Dictionary<string, string>());

    public override bool IsMatch(SyntaxNode node) =>
        node is ParenthesizedExpressionSyntax parenthesized
        && !SpansLines(parenthesized)
        && !TouchesAWord(parenthesized)
        && parenthesized.Parent is not InterpolationSyntax
        && (parenthesized.Expression is ParenthesizedExpressionSyntax
            || IsSelfContained(parenthesized.Expression)
            || IsWholeExpression(parenthesized));

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var parenthesized = (ParenthesizedExpressionSyntax)node;

        // Only the trivia next to the two parenthesis tokens is dropped; comments inside the expression travel with it.
        if (HasComment(parenthesized.OpenParenToken.TrailingTrivia) || HasComment(parenthesized.CloseParenToken.LeadingTrivia)
            || HasComment(parenthesized.Expression.GetLeadingTrivia()) || HasComment(parenthesized.Expression.GetTrailingTrivia()))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        if (SyntaxGuards.IsInsideExpressionTree(parenthesized, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.InsideExpressionTree);
        }

        // Asked for the inner expression: parentheses have no operation of their own in the compiler's operation tree.
        return SyntaxGuards.IsObservedByCallerArgumentExpression(parenthesized.Expression, model, cancellationToken)
            ? FixDecision.Unsafe(ReasonCodes.CallerArgumentExpression)
            : FixDecision.Safe;
    }

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model)
    {
        var parenthesized = (ParenthesizedExpressionSyntax)node;
        return parenthesized.Expression.WithTriviaFrom(parenthesized);
    }

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node) =>
        ("These parentheses do not change how the expression is evaluated; remove them.", new Dictionary<string, string>());

    /// <summary>Expressions that bind tighter than any operator: they mean the same with or without parentheses.</summary>
    private static bool IsSelfContained(ExpressionSyntax expression) =>
        expression is IdentifierNameSyntax or LiteralExpressionSyntax or ThisExpressionSyntax or InvocationExpressionSyntax
            or ElementAccessExpressionSyntax or TypeOfExpressionSyntax or DefaultExpressionSyntax or SizeOfExpressionSyntax
        || expression.IsKind(SyntaxKind.SimpleMemberAccessExpression);

    /// <summary>Positions where the parentheses enclose the complete expression, so there is no operator to group against.</summary>
    private static bool IsWholeExpression(ParenthesizedExpressionSyntax parenthesized)
    {
        var inner = parenthesized.Expression;

        // Left alone on purpose: "(a = b)" and "(x => x)" are usually written with parentheses for emphasis.
        if (inner is AssignmentExpressionSyntax or AnonymousFunctionExpressionSyntax or QueryExpressionSyntax)
        {
            return false;
        }

        // "F((a < b), (c > d))" would read as a call of the generic method F<b, c> without the parentheses.
        if (parenthesized.Parent is ArgumentSyntax
            && (inner.IsKind(SyntaxKind.LessThanExpression) || inner.IsKind(SyntaxKind.GreaterThanExpression)))
        {
            return false;
        }

        return parenthesized.Parent switch
        {
            ReturnStatementSyntax or YieldStatementSyntax or ThrowStatementSyntax => true,
            EqualsValueClauseSyntax or ArrowExpressionClauseSyntax or ArgumentSyntax => true,
            AssignmentExpressionSyntax assignment => assignment.Right == parenthesized,
            IfStatementSyntax ifStatement => ifStatement.Condition == parenthesized,
            WhileStatementSyntax whileStatement => whileStatement.Condition == parenthesized,
            DoStatementSyntax doStatement => doStatement.Condition == parenthesized,
            _ => false
        };
    }

    /// <summary>Parentheses that open or close on their own line are layout, not noise; they are not reported.</summary>
    private static bool SpansLines(ParenthesizedExpressionSyntax parenthesized) =>
        HasLineBreak(parenthesized.OpenParenToken.TrailingTrivia) || HasLineBreak(parenthesized.CloseParenToken.LeadingTrivia)
        || HasLineBreak(parenthesized.Expression.GetLeadingTrivia()) || HasLineBreak(parenthesized.Expression.GetTrailingTrivia());

    /// <summary>
    /// "return(x);" would become "returnx;". The missing space belongs to the neighbouring token, which a fix
    /// of this node must not touch, so such parentheses are left to the developer.
    /// </summary>
    private static bool TouchesAWord(ParenthesizedExpressionSyntax parenthesized)
    {
        var previous = parenthesized.OpenParenToken.GetPreviousToken();
        var next = parenthesized.CloseParenToken.GetNextToken();
        return (IsWord(previous) && previous.TrailingTrivia.Count == 0 && parenthesized.GetLeadingTrivia().Count == 0)
            || (IsWord(next) && next.LeadingTrivia.Count == 0 && parenthesized.GetTrailingTrivia().Count == 0);
    }

    private static bool HasLineBreak(SyntaxTriviaList trivia) => trivia.Any(item => item.IsKind(SyntaxKind.EndOfLineTrivia));

    private static bool HasComment(SyntaxTriviaList trivia) => trivia.Any(item => !item.IsKind(SyntaxKind.WhitespaceTrivia));

    private static bool IsWord(SyntaxToken token) =>
        token.IsKind(SyntaxKind.IdentifierToken) || SyntaxFacts.IsKeywordKind(token.Kind());
}
