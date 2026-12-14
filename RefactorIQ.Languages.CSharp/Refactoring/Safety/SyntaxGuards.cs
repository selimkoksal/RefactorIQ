using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace RefactorIQ.Languages.CSharp.Refactoring.Safety;

/// <summary>Context checks shared by the fixable rules. Each one answers a single yes/no safety question.</summary>
internal static class SyntaxGuards
{
    /// <summary>
    /// True when a comment, preprocessor directive, disabled code or skipped text sits inside the node.
    /// A rewrite would have to delete or move it, so such nodes are never rewritten automatically.
    /// Trivia before the first token and after the last token is carried over unchanged and is therefore fine.
    /// </summary>
    public static bool HasInteriorCommentOrDirective(SyntaxNode node)
    {
        var firstToken = node.GetFirstToken();
        var lastToken = node.GetLastToken();

        foreach (var token in node.DescendantTokens())
        {
            if (token != firstToken && token.LeadingTrivia.Any(IsSignificant))
            {
                return true;
            }

            if (token != lastToken && token.TrailingTrivia.Any(IsSignificant))
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>
    /// True when part of the code is switched off by #if. The compiler never looked at that text, so a name
    /// that seems unused - a variable, a using directive - may be needed there in another build configuration.
    /// </summary>
    public static bool ContainsDisabledCode(SyntaxNode scope) =>
        scope.DescendantTrivia().Any(trivia => trivia.IsKind(SyntaxKind.DisabledTextTrivia));

    /// <summary>
    /// For fixes that delete a whole line: true when a comment shares that line with the node, or when a
    /// preprocessor directive is attached to it. Comments on the lines above are kept by the engine and are fine.
    /// </summary>
    public static bool HasCommentOnItsLineOrDirective(SyntaxNode node)
    {
        var leading = node.GetLeadingTrivia();
        var lastLineBreak = leading.LastOrDefault(trivia => trivia.IsKind(SyntaxKind.EndOfLineTrivia));
        var sameLine = leading.Skip(leading.IndexOf(lastLineBreak) + 1).Concat(node.GetTrailingTrivia());

        return sameLine.Any(IsSignificant) || leading.Any(trivia => trivia.IsDirective) || HasInteriorCommentOrDirective(node);
    }

    /// <summary>
    /// True when the node is inside a lambda that is compiled to an expression tree (or inside a LINQ query).
    /// Such code is data inspected at run time, for example by a database provider, so its exact shape is observable.
    /// </summary>
    public static bool IsInsideExpressionTree(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        foreach (var ancestor in node.Ancestors())
        {
            if (ancestor is QueryExpressionSyntax)
            {
                return true;
            }

            if (ancestor is LambdaExpressionSyntax lambda
                && IsExpressionTreeType(model.GetTypeInfo(lambda, cancellationToken).ConvertedType))
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>Expression&lt;T&gt; derives from LambdaExpression, which derives from Expression: all three hold a tree.</summary>
    private static bool IsExpressionTreeType(ITypeSymbol? type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            if (current.Name == "Expression" && current.ContainingNamespace.ToDisplayString() == "System.Linq.Expressions")
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>
    /// True when the node is part of an argument whose source text is captured by a
    /// [CallerArgumentExpression] parameter. Changing the text would change a value the program can see.
    /// </summary>
    public static bool IsObservedByCallerArgumentExpression(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        // The operation tree is walked instead of the syntax tree: it also knows the arguments that have no
        // ArgumentSyntax of their own shape (parenthesised arguments, extension receivers, indexers, initializers).
        var operation = node.AncestorsAndSelf()
            .Select(candidate => model.GetOperation(candidate, cancellationToken))
            .FirstOrDefault(found => found is not null);

        for (; operation is not null; operation = operation.Parent)
        {
            if (operation is IArgumentOperation { Parameter: { } parameter }
                && SiblingParameters(parameter).Any(candidate => Captures(candidate, parameter)))
            {
                return true;
            }
        }

        return false;
    }

    private static IEnumerable<IParameterSymbol> SiblingParameters(IParameterSymbol parameter) => parameter.ContainingSymbol switch
    {
        IMethodSymbol method => method.Parameters,
        IPropertySymbol indexer => indexer.Parameters,
        _ => []
    };

    private static bool Captures(IParameterSymbol candidate, IParameterSymbol observed) =>
        candidate.GetAttributes().Any(attribute =>
            attribute.AttributeClass?.Name == "CallerArgumentExpressionAttribute"
            && attribute.ConstructorArguments.Length == 1
            && attribute.ConstructorArguments[0].Value as string == observed.Name);

    private static bool IsSignificant(SyntaxTrivia trivia) =>
        !trivia.IsKind(SyntaxKind.WhitespaceTrivia) && !trivia.IsKind(SyntaxKind.EndOfLineTrivia);
}
