using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;

namespace RefactorIQ.Languages.CSharp.Refactoring.Safety;

/// <summary>Small helpers for inspecting and building boolean expressions.</summary>
internal static class BooleanExpressions
{
    public static ExpressionSyntax StripParentheses(ExpressionSyntax expression)
    {
        while (expression is ParenthesizedExpressionSyntax parenthesized)
        {
            expression = parenthesized.Expression;
        }

        return expression;
    }

    public static bool IsBooleanLiteral(ExpressionSyntax expression, out bool value)
    {
        var inner = StripParentheses(expression);
        value = inner.IsKind(SyntaxKind.TrueLiteralExpression);
        return value || inner.IsKind(SyntaxKind.FalseLiteralExpression);
    }

    /// <summary>
    /// Decides whether an expression really is a plain <c>bool</c> value. Anything else
    /// (bool?, dynamic, a type with its own conversion or operators, an unresolved type) is reported as unsafe.
    /// </summary>
    public static FixDecision CheckPlainBoolean(ExpressionSyntax expression, SemanticModel model, CancellationToken cancellationToken)
    {
        var typeInfo = model.GetTypeInfo(expression, cancellationToken);
        var type = typeInfo.Type;

        if (type is null || type.TypeKind == TypeKind.Error)
        {
            return FixDecision.Unsafe(ReasonCodes.OperandTypeUnresolved);
        }

        if (type.TypeKind == TypeKind.Dynamic)
        {
            return FixDecision.Unsafe(ReasonCodes.DynamicOperand);
        }

        if (type.OriginalDefinition.SpecialType == SpecialType.System_Nullable_T)
        {
            // "flag == true" on bool? also answers "is it null?", so removing the comparison changes the meaning.
            return FixDecision.Unsafe(ReasonCodes.NullableOperand);
        }

        if (type.SpecialType != SpecialType.System_Boolean)
        {
            // A user type that converts itself to bool, or that defines its own operators (==, !, true/false).
            return model.GetConversion(expression, cancellationToken).IsUserDefined
                ? FixDecision.Unsafe(ReasonCodes.ImplicitConversion)
                : FixDecision.Unsafe(ReasonCodes.UserDefinedOperator);
        }

        // The value must be used as bool exactly as written - no user-defined or implicit conversion in between.
        return model.GetConversion(expression, cancellationToken).IsIdentity
            ? FixDecision.Safe
            : FixDecision.Unsafe(ReasonCodes.ImplicitConversion);
    }

    /// <summary>True when the operator is the compiler's own operator on bool, not one declared by a user type.</summary>
    public static bool IsBuiltInOperator(ExpressionSyntax operatorExpression, SemanticModel model, CancellationToken cancellationToken) =>
        model.GetSymbolInfo(operatorExpression, cancellationToken).Symbol is IMethodSymbol { MethodKind: MethodKind.BuiltinOperator };

    /// <summary>
    /// Builds the logical negation of <paramref name="expression"/> without changing how it is grouped:
    /// <c>!x</c> becomes <c>x</c>, simple operands get a leading <c>!</c>, everything else is parenthesised first.
    /// </summary>
    public static ExpressionSyntax Negate(ExpressionSyntax expression, SemanticModel model)
    {
        var inner = StripParentheses(expression);

        if (inner is PrefixUnaryExpressionSyntax negation
            && negation.IsKind(SyntaxKind.LogicalNotExpression)
            && IsBuiltInOperator(negation, model, CancellationToken.None))
        {
            return negation.Operand.WithoutTrivia();
        }

        return Not(BindsTighterThanNegation(inner) ? inner.WithoutTrivia() : Parenthesize(inner.WithoutTrivia()));
    }

    /// <summary>
    /// <c>!operand</c>. The tokens are created without any trivia on purpose: the factory's default tokens carry
    /// invisible "elastic" trivia meant for the Formatter, and then the tree would differ from its own printed text.
    /// </summary>
    public static PrefixUnaryExpressionSyntax Not(ExpressionSyntax operand) =>
        SyntaxFactory.PrefixUnaryExpression(SyntaxKind.LogicalNotExpression, PlainToken(SyntaxKind.ExclamationToken), operand);

    private static ParenthesizedExpressionSyntax Parenthesize(ExpressionSyntax expression) =>
        SyntaxFactory.ParenthesizedExpression(
            PlainToken(SyntaxKind.OpenParenToken),
            expression,
            PlainToken(SyntaxKind.CloseParenToken));

    private static SyntaxToken PlainToken(SyntaxKind kind) =>
        SyntaxFactory.Token(SyntaxTriviaList.Empty, kind, SyntaxTriviaList.Empty);

    /// <summary>
    /// Removes redundant outer parentheses when the expression lands in a position where they cannot matter
    /// (e.g. <c>if ((a &amp;&amp; b))</c> or <c>return (x);</c>). Elsewhere the parentheses are kept as written.
    /// </summary>
    public static ExpressionSyntax UnwrapWhereRedundant(ExpressionSyntax expression, SyntaxNode replacedNode)
    {
        var isRedundantPosition = replacedNode.Parent is
            IfStatementSyntax or WhileStatementSyntax or DoStatementSyntax or ReturnStatementSyntax
            or EqualsValueClauseSyntax or ArgumentSyntax or ParenthesizedExpressionSyntax
            or ArrowExpressionClauseSyntax or ExpressionStatementSyntax;

        return isRedundantPosition ? StripParentheses(expression) : expression;
    }

    private static bool BindsTighterThanNegation(ExpressionSyntax expression) => expression is
        IdentifierNameSyntax or GenericNameSyntax or MemberAccessExpressionSyntax or InvocationExpressionSyntax
        or ElementAccessExpressionSyntax or ThisExpressionSyntax or LiteralExpressionSyntax;
}
