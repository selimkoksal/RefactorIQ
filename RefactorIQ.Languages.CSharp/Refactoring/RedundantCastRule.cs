using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>RF010 - <c>(int)count</c> becomes <c>count</c> when <c>count</c> already is an <c>int</c>.</summary>
public sealed class RedundantCastRule : FixableRuleBase
{
    // Compared as text as well, because two tuple types with different element names are the "same" symbol.
    private static readonly SymbolDisplayFormat ExactTypeFormat = SymbolDisplayFormat.FullyQualifiedFormat
        .AddMiscellaneousOptions(SymbolDisplayMiscellaneousOptions.IncludeNullableReferenceTypeModifier);

    public override RuleDescriptor Rule { get; } = new(
        Id: "RF010",
        Name: "Redundant Cast",
        Category: RuleCategory.Redundancy,
        Severity: Severity.Low,
        Description: "A cast to the type the expression already has.",
        Rationale: "A cast tells the reader that a conversion happens. When none happens, it only hides the real type of the expression.",
        Suggestion: "Remove the cast and use the expression directly.",
        SupportsAutoFix: true,
        DetectionCriteria: "A cast expression '(T)e' where the compiler classifies the conversion as an identity conversion and 'e' has exactly the type T (same nullability, same tuple element names). Casts that convert, box, unbox or call a user-defined conversion are not reported.",
        SafetyConditions:
        [
            "The operand has a type of its own (it is not null, default, a lambda or an interpolated string that could bind differently).",
            "The cast is not the receiver of a member or element access on a value type: there the cast produces a copy.",
            "After the fix the expression has the same type and converted type, and every name binds to the same symbol and overload.",
            "No comment or preprocessor directive lies inside the cast.",
            "The cast is not part of an expression tree and is not captured by a [CallerArgumentExpression] parameter."
        ],
        ExampleBefore: "int count = items.Count;\nlong total = (int)count * price;",
        ExampleAfter: "int count = items.Count;\nlong total = count * price;",
        Parameters: new Dictionary<string, string>());

    public override bool IsMatch(SyntaxNode node) => node is CastExpressionSyntax;

    protected override bool IsSmell(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var cast = (CastExpressionSyntax)node;
        var targetType = model.GetTypeInfo(cast, cancellationToken).Type;
        var operand = model.GetTypeInfo(cast.Expression, cancellationToken);
        var operandType = operand.Type;

        // With nullable reference types on, "(string)maybeNull" states that the value is not null: that is not redundant.
        if (operand.Nullability.FlowState == NullableFlowState.MaybeNull && cast.Type is not NullableTypeSyntax)
        {
            return false;
        }

        return targetType is not null && operandType is not null
            && targetType.TypeKind is not (TypeKind.Error or TypeKind.Dynamic)
            && operandType.TypeKind is not (TypeKind.Error or TypeKind.Dynamic)
            && model.ClassifyConversion(cast.Expression, targetType).IsIdentity
            && SymbolEqualityComparer.IncludeNullability.Equals(targetType, operandType)
            && string.Equals(targetType.ToDisplayString(ExactTypeFormat), operandType.ToDisplayString(ExactTypeFormat), StringComparison.Ordinal);
    }

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var cast = (CastExpressionSyntax)node;
        if (!IsSmell(cast, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.NoLongerApplicable);
        }

        if (SyntaxGuards.HasInteriorCommentOrDirective(cast))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        if (BindsByTargetType(cast.Expression) || ProducesNeededCopy(cast, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.CastChangesMeaning);
        }

        if (SyntaxGuards.IsInsideExpressionTree(cast, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.InsideExpressionTree);
        }

        return SyntaxGuards.IsObservedByCallerArgumentExpression(cast, model, cancellationToken)
            ? FixDecision.Unsafe(ReasonCodes.CallerArgumentExpression)
            : FixDecision.Safe;
    }

    public override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model)
    {
        var cast = (CastExpressionSyntax)node;

        // The type name is removed on purpose, so only the operand has to keep its meaning.
        return CodeEdit.SubstituteKeeping(cast.Expression, cast.Expression.WithTriviaFrom(cast));
    }

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node)
    {
        var type = ((CastExpressionSyntax)node).Type.ToString();
        return ($"The expression already has the type '{type}'; the cast is redundant.", new Dictionary<string, string> { ["type"] = type });
    }

    /// <summary>
    /// An interpolated string is a string on its own, but without the cast it may be handed to a parameter of
    /// another type (FormattableString, an interpolated string handler) and so select another overload.
    /// </summary>
    private static bool BindsByTargetType(ExpressionSyntax operand) =>
        BooleanExpressions.StripParentheses(operand) is InterpolatedStringExpressionSyntax;

    /// <summary>
    /// <c>((Point)p).Move()</c> changes a copy of a struct, <c>p.Move()</c> would change <c>p</c> itself.
    /// The same holds for a type parameter, which may be a struct.
    /// </summary>
    private static bool ProducesNeededCopy(CastExpressionSyntax cast, SemanticModel model, CancellationToken cancellationToken)
    {
        SyntaxNode outermost = cast;
        while (outermost.Parent is ParenthesizedExpressionSyntax parenthesized)
        {
            outermost = parenthesized;
        }

        var isReceiver = outermost.Parent switch
        {
            MemberAccessExpressionSyntax access => access.Expression == outermost,
            ElementAccessExpressionSyntax access => access.Expression == outermost,
            ConditionalAccessExpressionSyntax access => access.Expression == outermost,
            _ => false
        };

        var type = model.GetTypeInfo(cast, cancellationToken).Type;
        return isReceiver && (type is null || type.IsValueType || type.TypeKind == TypeKind.TypeParameter);
    }
}
