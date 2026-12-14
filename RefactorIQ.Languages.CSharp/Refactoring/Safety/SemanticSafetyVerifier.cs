using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace RefactorIQ.Languages.CSharp.Refactoring.Safety;

/// <summary>
/// What the compiler bound inside a piece of code: the type of its value and, in source order,
/// every symbol it refers to (variables read, methods and overloads called, objects created, assignments).
/// </summary>
internal sealed record SemanticSnapshot(string ValueType, string ConvertedType, IReadOnlyList<string> BoundSymbols)
{
    /// <summary>
    /// Equal snapshots mean: same value type, same conversion target, and exactly the same operations
    /// in the same order - nothing was dropped, duplicated, reordered or re-bound to another overload.
    /// </summary>
    public bool Matches(SemanticSnapshot other) =>
        ValueType == other.ValueType
        && ConvertedType == other.ConvertedType
        && BoundSymbols.SequenceEqual(other.BoundSymbols, StringComparer.Ordinal);
}

/// <summary>
/// Compares the meaning of code before and after a rewrite. A clean compilation alone does not show
/// that behaviour is preserved, so every fix is additionally checked with this binding comparison.
/// It still is a check, not a proof of behavioural equivalence.
/// </summary>
internal static class SemanticSafetyVerifier
{
    /// <summary>Snapshot of one node: the type of its value and everything bound inside it.</summary>
    public static SemanticSnapshot Capture(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken) =>
        Capture([node], [node], model, cancellationToken);

    /// <summary>
    /// Snapshot of a fix: the value type comes from <paramref name="valueNodes"/> (the code as a whole),
    /// the bound symbols from <paramref name="symbolNodes"/> (the parts that must keep their meaning).
    /// Both lists may be empty, for example when a declaration is removed and nothing takes its place.
    /// </summary>
    public static SemanticSnapshot Capture(
        IReadOnlyList<SyntaxNode> valueNodes,
        IReadOnlyList<SyntaxNode> symbolNodes,
        SemanticModel model,
        CancellationToken cancellationToken)
    {
        var value = valueNodes.Select(FindValueExpression).FirstOrDefault(expression => expression is not null);
        var typeInfo = value is null ? default : model.GetTypeInfo(value, cancellationToken);

        var boundSymbols = symbolNodes
            .SelectMany(node => node.DescendantNodesAndSelf())
            .Select(descendant => Describe(descendant, model, cancellationToken))
            .Where(description => description is not null)
            .Select(description => description!)
            .ToList();

        return new SemanticSnapshot(Display(typeInfo.Type), Display(typeInfo.ConvertedType), boundSymbols);
    }

    /// <summary>The expression whose value the rewritten code produces: the expression itself or the returned one.</summary>
    private static ExpressionSyntax? FindValueExpression(SyntaxNode node) => node switch
    {
        ExpressionSyntax expression => expression,
        ReturnStatementSyntax returnStatement => returnStatement.Expression,
        _ => node.DescendantNodes().OfType<ReturnStatementSyntax>().FirstOrDefault()?.Expression
    };

    private static string? Describe(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var isBindingRelevant = node is SimpleNameSyntax or InvocationExpressionSyntax or BaseObjectCreationExpressionSyntax
            or ElementAccessExpressionSyntax or AssignmentExpressionSyntax or AwaitExpressionSyntax
            || IsIncrementOrDecrement(node);

        if (!isBindingRelevant)
        {
            return null;
        }

        var symbol = model.GetSymbolInfo(node, cancellationToken).Symbol;
        return $"{node.Kind()}:{symbol?.ToDisplayString(SymbolDisplayFormat.FullyQualifiedFormat) ?? "?"}";
    }

    private static bool IsIncrementOrDecrement(SyntaxNode node) =>
        node.IsKind(SyntaxKind.PreIncrementExpression) || node.IsKind(SyntaxKind.PreDecrementExpression)
        || node.IsKind(SyntaxKind.PostIncrementExpression) || node.IsKind(SyntaxKind.PostDecrementExpression);

    private static string Display(ITypeSymbol? type) =>
        type?.ToDisplayString(SymbolDisplayFormat.FullyQualifiedFormat) ?? "?";
}
