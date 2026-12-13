using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace RefactorIQ.Languages.CSharp.Detectors;

/// <summary>
/// Uniform view of the syntax nodes that behave like a method (methods, constructors,
/// local functions, operators, accessors), so several detectors can share one definition.
/// </summary>
internal sealed record MethodLikeDeclaration(string Name, SyntaxToken NameToken, SyntaxNode? Body)
{
    public static MethodLikeDeclaration? TryCreate(SyntaxNode node) => node switch
    {
        MethodDeclarationSyntax method =>
            new(method.Identifier.ValueText, method.Identifier, (SyntaxNode?)method.Body ?? method.ExpressionBody),
        ConstructorDeclarationSyntax constructor =>
            new(constructor.Identifier.ValueText, constructor.Identifier, (SyntaxNode?)constructor.Body ?? constructor.ExpressionBody),
        LocalFunctionStatementSyntax localFunction =>
            new(localFunction.Identifier.ValueText, localFunction.Identifier, (SyntaxNode?)localFunction.Body ?? localFunction.ExpressionBody),
        OperatorDeclarationSyntax @operator =>
            new("operator " + @operator.OperatorToken.ValueText, @operator.OperatorToken, (SyntaxNode?)@operator.Body ?? @operator.ExpressionBody),
        AccessorDeclarationSyntax accessor =>
            new(accessor.Keyword.ValueText, accessor.Keyword, (SyntaxNode?)accessor.Body ?? accessor.ExpressionBody),
        _ => null
    };
}
