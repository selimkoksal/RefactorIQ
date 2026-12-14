using Microsoft.CodeAnalysis;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// Base class of the rules whose fix turns one node into one other node (an expression into a simpler
/// expression, an if-else into a return). Such a rule only builds the new node; the whole old node must
/// keep its meaning, which is exactly what <see cref="CodeEdit.Substitute"/> asks the engine to verify.
/// </summary>
public abstract class RefactoringRuleBase : FixableRuleBase
{
    public abstract SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model);

    public sealed override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model) =>
        CodeEdit.Substitute(node, CreateReplacement(node, model));
}
