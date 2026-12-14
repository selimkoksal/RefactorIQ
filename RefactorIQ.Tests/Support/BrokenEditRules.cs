using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring;

namespace RefactorIQ.Tests.Support;

/// <summary>
/// Deliberately wrong rules for the two edit kinds added with RF008-RF012 (removing a node, unfolding a statement).
/// Each claims to be safe, so the tests can prove that the engine itself catches the damage and rolls the step back.
/// </summary>
internal abstract class BrokenEditRuleBase(string id) : FixableRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        id, "Broken test rule", RuleCategory.Redundancy, Severity.Low, "test", "test", "test", true, "test",
        [], "", "", new Dictionary<string, string>());

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken) => FixDecision.Safe;

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node) =>
        ("broken", new Dictionary<string, string>());
}

/// <summary>Removes every local declaration, used or not: the code that still reads the variable no longer compiles.</summary>
internal sealed class RemovesUsedLocalRule() : BrokenEditRuleBase("TX10")
{
    public override bool IsMatch(SyntaxNode node) => node is LocalDeclarationStatementSyntax;

    public override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model) => CodeEdit.Remove();
}

/// <summary>Unfolds a call statement into two copies of itself: the call would run twice.</summary>
internal sealed class DuplicatesCallStatementRule() : BrokenEditRuleBase("TX11")
{
    public override bool IsMatch(SyntaxNode node) =>
        node is ExpressionStatementSyntax { Expression: InvocationExpressionSyntax, Parent: BlockSyntax };

    public override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model) => CodeEdit.Unfold(node, [node, node]);
}

/// <summary>Unfolds the statement of an unbraced if into two statements: a place where only one statement can stand.</summary>
internal sealed class UnfoldsEmbeddedStatementRule() : BrokenEditRuleBase("TX12")
{
    public override bool IsMatch(SyntaxNode node) => node is ReturnStatementSyntax { Parent: IfStatementSyntax };

    public override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model) => CodeEdit.Unfold(node, [node, node]);
}
