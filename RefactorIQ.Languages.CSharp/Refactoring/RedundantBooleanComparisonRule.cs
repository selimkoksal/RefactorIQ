using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>RF001 - <c>flag == true</c> becomes <c>flag</c>, <c>flag == false</c> becomes <c>!flag</c>.</summary>
public sealed class RedundantBooleanComparisonRule : RefactoringRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        Id: "RF001",
        Name: "Redundant Boolean Comparison",
        Category: RuleCategory.Redundancy,
        Severity: Severity.Low,
        Description: "A boolean expression is compared with the literal true or false.",
        Rationale: "The comparison adds no information: a bool is already true or false. It makes conditions longer and harder to scan.",
        Suggestion: "Use the expression directly, or negate it with '!' when it is compared with false.",
        SupportsAutoFix: true,
        DetectionCriteria: "An == or != comparison where exactly one side is the literal true or false.",
        SafetyConditions:
        [
            "The other operand has exactly the type bool (not bool?, not dynamic).",
            "The comparison uses the built-in bool operator, not a user-defined one.",
            "No implicit or user-defined conversion is applied to the operand.",
            "The expression is not inside an expression tree or LINQ query.",
            "The expression is not captured by a [CallerArgumentExpression] parameter.",
            "No comment or preprocessor directive lies inside the expression."
        ],
        ExampleBefore: "if (isActive == true)\n{\n    Notify();\n}",
        ExampleAfter: "if (isActive)\n{\n    Notify();\n}",
        Parameters: new Dictionary<string, string>());

    public override bool IsMatch(SyntaxNode node) =>
        node is BinaryExpressionSyntax binary
        && (binary.IsKind(SyntaxKind.EqualsExpression) || binary.IsKind(SyntaxKind.NotEqualsExpression))
        // Exactly one literal: "true == false" is a constant expression, not this smell.
        && (BooleanExpressions.IsBooleanLiteral(binary.Left, out _) ^ BooleanExpressions.IsBooleanLiteral(binary.Right, out _));

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var binary = (BinaryExpressionSyntax)node;
        var (operand, _) = Split(binary);

        // A type may declare its own ==/!= that does something entirely different from comparing booleans.
        if (model.GetSymbolInfo(binary, cancellationToken).Symbol is IMethodSymbol { MethodKind: MethodKind.UserDefinedOperator })
        {
            return FixDecision.Unsafe(ReasonCodes.UserDefinedOperator);
        }

        var operandCheck = BooleanExpressions.CheckPlainBoolean(operand, model, cancellationToken);
        if (operandCheck.Safety != FixSafety.Safe)
        {
            return operandCheck;
        }

        if (!BooleanExpressions.IsBuiltInOperator(binary, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.UserDefinedOperator);
        }

        if (SyntaxGuards.HasInteriorCommentOrDirective(binary))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        if (SyntaxGuards.IsInsideExpressionTree(binary, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.InsideExpressionTree);
        }

        return SyntaxGuards.IsObservedByCallerArgumentExpression(binary, model, cancellationToken)
            ? FixDecision.Unsafe(ReasonCodes.CallerArgumentExpression)
            : FixDecision.Safe;
    }

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model)
    {
        var binary = (BinaryExpressionSyntax)node;
        var (operand, literal) = Split(binary);

        // "x == true" and "x != false" keep the value of x; the other two combinations invert it.
        var keepsValue = binary.IsKind(SyntaxKind.EqualsExpression) == literal;
        var replacement = keepsValue
            ? BooleanExpressions.UnwrapWhereRedundant(operand, binary).WithoutTrivia()
            : BooleanExpressions.UnwrapWhereRedundant(BooleanExpressions.Negate(operand, model), binary);

        // Whitespace and comments around the comparison stay exactly where they were.
        return replacement.WithLeadingTrivia(binary.GetLeadingTrivia()).WithTrailingTrivia(binary.GetTrailingTrivia());
    }

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node)
    {
        var (_, literal) = Split((BinaryExpressionSyntax)node);
        var literalText = literal ? "true" : "false";
        return ($"Comparison with the boolean literal {literalText} is redundant.",
            new Dictionary<string, string> { ["literal"] = literalText });
    }

    /// <summary>Separates the comparison into the meaningful operand and the value of the literal.</summary>
    private static (ExpressionSyntax Operand, bool Literal) Split(BinaryExpressionSyntax binary) =>
        BooleanExpressions.IsBooleanLiteral(binary.Right, out var rightValue)
            ? (binary.Left, rightValue)
            : (binary.Right, BooleanExpressions.IsBooleanLiteral(binary.Left, out var leftValue) && leftValue);
}
