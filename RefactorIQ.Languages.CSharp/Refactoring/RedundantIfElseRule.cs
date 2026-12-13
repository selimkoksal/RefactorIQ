using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>RF002 - <c>if (c) return true; else return false;</c> becomes <c>return c;</c>.</summary>
public sealed class RedundantIfElseRule : RefactoringRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        Id: "RF002",
        Name: "Redundant If-Else",
        Category: RuleCategory.Redundancy,
        Severity: Severity.Medium,
        Description: "An if-else whose branches only return the literals true and false.",
        Rationale: "The condition already is the answer. Five lines of branching hide a single boolean expression.",
        Suggestion: "Return the condition itself (or its negation when the branches are swapped).",
        SupportsAutoFix: true,
        DetectionCriteria: "An if statement with an else branch where each branch consists of exactly one 'return true;' or 'return false;' and the two literals differ.",
        SafetyConditions:
        [
            "The condition has exactly the type bool (no 'operator true', no implicit conversion, not dynamic).",
            "The returned literals are used as bool (the method does not return object, bool? or dynamic).",
            "Each branch contains nothing but the return statement, so no other behaviour is lost.",
            "No comment or preprocessor directive lies inside the if-else.",
            "The statement is not part of an argument captured by a [CallerArgumentExpression] parameter."
        ],
        ExampleBefore: "if (isActive)\n{\n    return true;\n}\nelse\n{\n    return false;\n}",
        ExampleAfter: "return isActive;",
        Parameters: new Dictionary<string, string>());

    public override bool IsMatch(SyntaxNode node) =>
        node is IfStatementSyntax { Else: { Statement: not IfStatementSyntax } elseClause } ifStatement
        && TryGetReturnedLiteral(ifStatement.Statement, out var whenTrue, out _)
        && TryGetReturnedLiteral(elseClause.Statement, out var whenFalse, out _)
        && whenTrue != whenFalse;

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var ifStatement = (IfStatementSyntax)node;

        var conditionCheck = BooleanExpressions.CheckPlainBoolean(ifStatement.Condition, model, cancellationToken);
        if (conditionCheck.Safety != FixSafety.Safe)
        {
            return conditionCheck;
        }

        TryGetReturnedLiteral(ifStatement.Statement, out _, out var thenLiteral);
        TryGetReturnedLiteral(ifStatement.Else!.Statement, out _, out var elseLiteral);
        if (!IsUsedAsBoolean(thenLiteral!, model, cancellationToken) || !IsUsedAsBoolean(elseLiteral!, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.ReturnTypeNotBoolean);
        }

        if (SyntaxGuards.HasInteriorCommentOrDirective(ifStatement))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        // A statement lambda passed as an argument can have its source text captured as well.
        return SyntaxGuards.IsObservedByCallerArgumentExpression(ifStatement, model, cancellationToken)
            ? FixDecision.Unsafe(ReasonCodes.CallerArgumentExpression)
            : FixDecision.Safe;
    }

    public override SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model)
    {
        var ifStatement = (IfStatementSyntax)node;
        TryGetReturnedLiteral(ifStatement.Statement, out var returnsTrueWhenConditionHolds, out _);

        var value = returnsTrueWhenConditionHolds
            ? BooleanExpressions.StripParentheses(ifStatement.Condition).WithoutTrivia()
            : BooleanExpressions.StripParentheses(BooleanExpressions.Negate(ifStatement.Condition, model));

        // The new statement takes the indentation of the 'if' and the line ending of the old statement.
        return SyntaxFactory.ReturnStatement(
            SyntaxFactory.Token(ifStatement.GetLeadingTrivia(), SyntaxKind.ReturnKeyword, SyntaxFactory.TriviaList(SyntaxFactory.Space)),
            value,
            SyntaxFactory.Token(SyntaxFactory.TriviaList(), SyntaxKind.SemicolonToken, ifStatement.GetTrailingTrivia()));
    }

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node) =>
        ("This if-else only returns boolean literals; return the condition instead.", new Dictionary<string, string>());

    /// <summary>Accepts <c>return true;</c> / <c>return false;</c>, alone or as the only statement of a block.</summary>
    private static bool TryGetReturnedLiteral(StatementSyntax statement, out bool value, out ExpressionSyntax? literal)
    {
        if (statement is BlockSyntax { Statements.Count: 1 } block)
        {
            statement = block.Statements[0];
        }

        if (statement is ReturnStatementSyntax { Expression: { } expression } && BooleanExpressions.IsBooleanLiteral(expression, out value))
        {
            literal = expression;
            return true;
        }

        value = false;
        literal = null;
        return false;
    }

    private static bool IsUsedAsBoolean(ExpressionSyntax literal, SemanticModel model, CancellationToken cancellationToken) =>
        model.GetTypeInfo(literal, cancellationToken).ConvertedType?.SpecialType == SpecialType.System_Boolean;
}
