using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// RF009 - when the if-branch always leaves (return, throw, break, continue), the code after the if is only
/// reached when the condition was false. The <c>else</c> around it adds nothing but a level of indentation.
/// </summary>
public sealed class RedundantElseRule : FixableRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        Id: "RF009",
        Name: "Redundant Else",
        Category: RuleCategory.Redundancy,
        Severity: Severity.Low,
        Description: "An else after an if-branch that always returns, throws, breaks or continues.",
        Rationale: "The else branch is the only way to continue anyway. Without the else the main path of the method is less indented and easier to follow (guard clause style).",
        Suggestion: "Remove the else keyword and its braces and place the statements after the if statement.",
        SupportsAutoFix: true,
        DetectionCriteria: "An if statement with an else clause where the compiler's control-flow analysis shows that the end of the if-branch cannot be reached. If-else statements that only return true and false belong to RF002 and are not reported here.",
        SafetyConditions:
        [
            "The if statement stands directly in a block or switch section, so the moved statements have a place to go.",
            "The if statement and the else block are written on lines of their own, so the statements can be moved with their layout.",
            "No variable or local function declared in the else block has a name that also occurs elsewhere in the enclosing member: outside the else block the names would collide or change meaning.",
            "The else block contains no using declaration (its Dispose call would move to the end of the enclosing block), and its variables do not meet goto in the same member.",
            "No comment or preprocessor directive is attached to the else keyword or its braces.",
            "Every moved statement keeps its text, and after the fix the code compiles and calls the same members in the same order."
        ],
        ExampleBefore: "if (order == null)\n{\n    throw new ArgumentNullException(nameof(order));\n}\nelse\n{\n    Save(order);\n}",
        ExampleAfter: "if (order == null)\n{\n    throw new ArgumentNullException(nameof(order));\n}\n\nSave(order);",
        Parameters: new Dictionary<string, string>());

    public override bool IsMatch(SyntaxNode node) =>
        node is IfStatementSyntax { Else: not null } ifStatement && !IsBooleanReturnPair(ifStatement);

    protected override bool IsSmell(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var flow = model.AnalyzeControlFlow(((IfStatementSyntax)node).Statement);
        return flow is { Succeeded: true, EndPointIsReachable: false };
    }

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var ifStatement = (IfStatementSyntax)node;
        if (!IsSmell(ifStatement, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.NoLongerApplicable);
        }

        // The fix moves whole lines. "else if", an unbraced else and one-line layouts are reported only.
        if (ifStatement.Parent is not (BlockSyntax or SwitchSectionSyntax)
            || ifStatement.Else!.Statement is not BlockSyntax { Statements.Count: > 0 } elseBlock
            || !IsLaidOutOnOwnLines(ifStatement, elseBlock))
        {
            return FixDecision.Unsafe(ReasonCodes.NeedsEnclosingBlock);
        }

        if (HasCommentOrDirectiveAroundElse(ifStatement, elseBlock))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        var member = ifStatement.Ancestors().OfType<MemberDeclarationSyntax>().First();
        var scope = member is GlobalStatementSyntax ? member.Parent! : member;
        var movedNames = elseBlock.Statements.SelectMany(DeclaredNames).ToHashSet(StringComparer.Ordinal);

        if (ChangesLifetime(elseBlock, scope, movedNames))
        {
            return FixDecision.Unsafe(ReasonCodes.ResourceLifetime);
        }

        if (movedNames.Count > 0 && SyntaxGuards.ContainsDisabledCode(scope))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        return OccursOutside(elseBlock, scope, movedNames)
            ? FixDecision.Unsafe(ReasonCodes.NameConflictInScope)
            : FixDecision.Safe;
    }

    public override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model)
    {
        var ifStatement = (IfStatementSyntax)node;
        var elseBlock = (BlockSyntax)ifStatement.Else!.Statement;

        // The if keeps everything up to the end of its branch, including the line break that follows it.
        var ifWithoutElse = ifStatement.WithElse(null);

        // One blank line separates the guard from the code that follows it; it copies the file's own line ending.
        var blankLine = ifStatement.Statement.GetTrailingTrivia().Where(trivia => trivia.IsKind(SyntaxKind.EndOfLineTrivia)).Take(1);
        var statements = elseBlock.Statements.Select(statement => Outdent(statement, elseBlock)).ToList();
        statements[0] = statements[0].WithLeadingTrivia(blankLine.Concat(statements[0].GetLeadingTrivia()));

        return CodeEdit.Unfold(ifStatement, [ifWithoutElse, .. statements]);
    }

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node) =>
        ("The if-branch always leaves this block, so the else is redundant.", new Dictionary<string, string>());

    /// <summary>The shape RF002 turns into a single return statement; reporting it twice would only be noise.</summary>
    private static bool IsBooleanReturnPair(IfStatementSyntax ifStatement) =>
        ReturnsBooleanLiteral(ifStatement.Statement) && ReturnsBooleanLiteral(ifStatement.Else!.Statement);

    private static bool ReturnsBooleanLiteral(StatementSyntax statement)
    {
        var single = statement is BlockSyntax { Statements.Count: 1 } block ? block.Statements[0] : statement;
        return single is ReturnStatementSyntax { Expression: { } value } && BooleanExpressions.IsBooleanLiteral(value, out _);
    }

    /// <summary>"if", "else", both else braces and every moved statement start a line; nothing follows the closing brace.</summary>
    private static bool IsLaidOutOnOwnLines(IfStatementSyntax ifStatement, BlockSyntax elseBlock) =>
        EndsWithLineBreak(ifStatement.Statement.GetTrailingTrivia())
        && EndsWithLineBreak(elseBlock.OpenBraceToken.TrailingTrivia)
        && EndsWithLineBreak(elseBlock.CloseBraceToken.TrailingTrivia)
        && StartsLine(elseBlock.CloseBraceToken)
        && elseBlock.Statements.All(statement => StartsLine(statement.GetFirstToken()));

    private static bool EndsWithLineBreak(SyntaxTriviaList trivia) =>
        trivia.Count > 0 && trivia[^1].IsKind(SyntaxKind.EndOfLineTrivia);

    private static bool StartsLine(SyntaxToken token) => EndsWithLineBreak(token.GetPreviousToken().TrailingTrivia);

    /// <summary>Trivia of the tokens the fix deletes: "else", "{" and "}". Comments inside the moved statements are kept.</summary>
    private static bool HasCommentOrDirectiveAroundElse(IfStatementSyntax ifStatement, BlockSyntax elseBlock)
    {
        var elseKeyword = ifStatement.Else!.ElseKeyword;
        var deleted = elseKeyword.LeadingTrivia.Concat(elseKeyword.TrailingTrivia)
            .Concat(elseBlock.OpenBraceToken.LeadingTrivia).Concat(elseBlock.OpenBraceToken.TrailingTrivia)
            .Concat(elseBlock.CloseBraceToken.LeadingTrivia).Concat(elseBlock.CloseBraceToken.TrailingTrivia)
            .Concat(ifStatement.Statement.GetTrailingTrivia());

        return deleted.Any(trivia => !trivia.IsKind(SyntaxKind.WhitespaceTrivia) && !trivia.IsKind(SyntaxKind.EndOfLineTrivia));
    }

    /// <summary>
    /// A using declaration is disposed at the end of its block; outside the else block that end comes later.
    /// A variable declared in the else block is a new variable each time the block is entered. With goto the
    /// enclosing block can run the if statement again without being re-entered, and a lambda could tell the difference.
    /// </summary>
    private static bool ChangesLifetime(BlockSyntax elseBlock, SyntaxNode scope, HashSet<string> movedNames) =>
        elseBlock.Statements.OfType<LocalDeclarationStatementSyntax>().Any(local => !local.UsingKeyword.IsKind(SyntaxKind.None))
        || (movedNames.Count > 0 && scope.DescendantNodes().Any(node => node is GotoStatementSyntax or LabeledStatementSyntax));

    /// <summary>
    /// Names declared directly in the else block become visible in the whole enclosing block after the fix.
    /// Conservative on purpose: if such a name occurs anywhere else in the member - as another declaration, or as
    /// a use that today means a field - the fix is refused, because that occurrence could change its meaning.
    /// </summary>
    private static bool OccursOutside(BlockSyntax elseBlock, SyntaxNode scope, HashSet<string> movedNames) =>
        movedNames.Count > 0
        && scope.DescendantTokens()
            .Where(token => token.IsKind(SyntaxKind.IdentifierToken) && !elseBlock.Span.Contains(token.Span))
            .Any(token => movedNames.Contains(token.ValueText));

    private static IEnumerable<string> DeclaredNames(StatementSyntax statement) => statement switch
    {
        LocalFunctionStatementSyntax function => [function.Identifier.ValueText],

        // Out variables and pattern variables of a statement live in the enclosing block as well.
        _ => statement.DescendantTokens()
            .Where(token => token.IsKind(SyntaxKind.IdentifierToken) && IsDeclaration(token) && IsVisibleInBlock(token, statement))
            .Select(token => token.ValueText)
    };

    private static bool IsDeclaration(SyntaxToken token) =>
        token.Parent is VariableDeclaratorSyntax or SingleVariableDesignationSyntax or ParameterSyntax
            or LocalFunctionStatementSyntax or ForEachStatementSyntax or CatchDeclarationSyntax;

    /// <summary>A name declared inside a nested block, lambda or loop of the statement never reaches the outer block.</summary>
    private static bool IsVisibleInBlock(SyntaxToken token, StatementSyntax statement) =>
        !token.Parent!.Ancestors().TakeWhile(ancestor => ancestor != statement)
            .Any(ancestor => ancestor is BlockSyntax or AnonymousFunctionExpressionSyntax or LocalFunctionStatementSyntax
                or ForStatementSyntax or CommonForEachStatementSyntax or UsingStatementSyntax or FixedStatementSyntax
                or SwitchSectionSyntax or CatchClauseSyntax or SwitchExpressionArmSyntax);

    /// <summary>Moves a statement one level out: every line loses the indentation the else block added.</summary>
    private static StatementSyntax Outdent(StatementSyntax statement, BlockSyntax elseBlock)
    {
        var inner = IndentationOf(elseBlock.Statements[0].GetFirstToken());
        var outer = IndentationOf(elseBlock.CloseBraceToken);
        if (inner.Length <= outer.Length || !inner.StartsWith(outer, StringComparison.Ordinal))
        {
            return statement;
        }

        var extra = inner.Length - outer.Length;
        return statement.ReplaceTokens(
            statement.DescendantTokens().Where(token => IndentationOf(token).Length >= inner.Length),
            (original, _) => original.WithLeadingTrivia(RemoveIndentation(original.LeadingTrivia, extra)));
    }

    /// <summary>The whitespace in front of a token that is the first one on its line; empty for any other token.</summary>
    private static string IndentationOf(SyntaxToken token)
    {
        var leading = token.LeadingTrivia;
        var startsLine = EndsWithLineBreak(token.GetPreviousToken().TrailingTrivia) || leading.Any(trivia => trivia.IsKind(SyntaxKind.EndOfLineTrivia));
        return startsLine && leading.Count > 0 && leading[^1].IsKind(SyntaxKind.WhitespaceTrivia) ? leading[^1].ToString() : string.Empty;
    }

    /// <summary>Shortens the whitespace at the start of every line in the trivia (comment lines above a statement move too).</summary>
    private static SyntaxTriviaList RemoveIndentation(SyntaxTriviaList trivia, int count)
    {
        var result = new List<SyntaxTrivia>(trivia.Count);
        var atLineStart = true;
        foreach (var item in trivia)
        {
            var text = item.ToString();
            result.Add(atLineStart && item.IsKind(SyntaxKind.WhitespaceTrivia) && text.Length >= count
                ? SyntaxFactory.Whitespace(text[count..])
                : item);
            atLineStart = item.IsKind(SyntaxKind.EndOfLineTrivia);
        }

        return SyntaxFactory.TriviaList(result);
    }
}
