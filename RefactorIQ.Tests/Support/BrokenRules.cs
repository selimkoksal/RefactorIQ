using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring;

namespace RefactorIQ.Tests.Support;

/// <summary>
/// Deliberately wrong rules. Each one claims its fix is safe and then produces a harmful rewrite,
/// so the tests can prove that the engine's own validation catches the mistake and rolls it back.
/// </summary>
internal abstract class BrokenRuleBase(string id) : RefactoringRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        id, "Broken test rule", RuleCategory.Redundancy, Severity.Low, "test", "test", "test", true, "test",
        [], "", "", new Dictionary<string, string>());

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken) => FixDecision.Safe;

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node) =>
        ("broken", new Dictionary<string, string>());
}

/// <summary>Rewrites <c>Call() &amp;&amp; x</c> to <c>x</c>: silently drops a method call (a lost side effect).</summary>
internal sealed class DropsMethodCallRule() : BrokenRuleBase("TX01")
{
    public override bool IsMatch(SyntaxNode node) =>
        node is BinaryExpressionSyntax { Left: InvocationExpressionSyntax } binary && binary.IsKind(SyntaxKind.LogicalAndExpression);

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model) =>
        ((BinaryExpressionSyntax)node).Right.WithTriviaFrom(node);
}

/// <summary>Rewrites <c>(a + b) * c</c> to <c>a + b * c</c>: removes parentheses that carry meaning.</summary>
internal sealed class RemovesNeededParenthesesRule() : BrokenRuleBase("TX02")
{
    public override bool IsMatch(SyntaxNode node) =>
        node is ParenthesizedExpressionSyntax { Expression: BinaryExpressionSyntax, Parent: BinaryExpressionSyntax parent }
        && parent.IsKind(SyntaxKind.MultiplyExpression);

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model) =>
        ((ParenthesizedExpressionSyntax)node).Expression.WithTriviaFrom(node);
}

/// <summary>Duplicates a local declaration: the result parses and binds the same names but no longer compiles.</summary>
internal sealed class DuplicatesDeclarationRule() : BrokenRuleBase("TX03")
{
    public override bool IsMatch(SyntaxNode node) =>
        node is BlockSyntax { Statements: [LocalDeclarationStatementSyntax, ..], Parent: MethodDeclarationSyntax };

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model)
    {
        var block = (BlockSyntax)node;
        return block.WithStatements(block.Statements.Insert(0, block.Statements[0]));
    }
}

/// <summary>Renames a method but not its callers: the method is fine on its own, the rest of the file no longer compiles.</summary>
internal sealed class RenamesCalledMethodRule() : BrokenRuleBase("TX05")
{
    public override bool IsMatch(SyntaxNode node) =>
        node is MethodDeclarationSyntax { Identifier.ValueText: "Helper" };

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model)
    {
        var method = (MethodDeclarationSyntax)node;
        return method.WithIdentifier(SyntaxFactory.Identifier("Renamed").WithTriviaFrom(method.Identifier));
    }
}

/// <summary>Rewrites <c>x</c> to <c>x</c> forever: every pass reports the same smell again (never converges).</summary>
internal sealed class NeverConvergesRule() : BrokenRuleBase("TX04")
{
    public override bool IsMatch(SyntaxNode node) =>
        node is LiteralExpressionSyntax literal && literal.IsKind(SyntaxKind.NumericLiteralExpression);

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model)
    {
        // 1 -> 2 -> 1 -> ... : same type, same symbols, compiles - but the text keeps changing.
        var value = (int)((LiteralExpressionSyntax)node).Token.Value!;
        return SyntaxFactory.LiteralExpression(
                SyntaxKind.NumericLiteralExpression,
                SyntaxFactory.Literal(SyntaxTriviaList.Empty, value == 1 ? "2" : "1", value == 1 ? 2 : 1, SyntaxTriviaList.Empty))
            .WithTriviaFrom(node);
    }
}
