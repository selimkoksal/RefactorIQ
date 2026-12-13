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
                && model.GetTypeInfo(lambda, cancellationToken).ConvertedType is INamedTypeSymbol { Name: "Expression" } converted
                && converted.ContainingNamespace.ToDisplayString() == "System.Linq.Expressions")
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
        foreach (var argument in node.Ancestors().OfType<ArgumentSyntax>())
        {
            if (model.GetOperation(argument, cancellationToken) is not IArgumentOperation { Parameter: { } parameter })
            {
                continue;
            }

            if (parameter.ContainingSymbol is IMethodSymbol method && method.Parameters.Any(candidate => Captures(candidate, parameter)))
            {
                return true;
            }
        }

        return false;
    }

    private static bool Captures(IParameterSymbol candidate, IParameterSymbol observed) =>
        candidate.GetAttributes().Any(attribute =>
            attribute.AttributeClass?.Name == "CallerArgumentExpressionAttribute"
            && attribute.ConstructorArguments.Length == 1
            && attribute.ConstructorArguments[0].Value as string == observed.Name);

    private static bool IsSignificant(SyntaxTrivia trivia) =>
        !trivia.IsKind(SyntaxKind.WhitespaceTrivia) && !trivia.IsKind(SyntaxKind.EndOfLineTrivia);
}
