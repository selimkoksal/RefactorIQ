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
/// RF008 - a local variable that is declared and never mentioned again is removed.
/// The declaration is only deleted when its initializer provably does nothing: a call, an object creation
/// or anything else that can have an effect or throw is reported but left in place.
/// </summary>
public sealed class UnusedLocalVariableRule : FixableRuleBase
{
    public override RuleDescriptor Rule { get; } = new(
        Id: "RF008",
        Name: "Unused Local Variable",
        Category: RuleCategory.Maintainability,
        Severity: Severity.Low,
        Description: "A local variable or local constant that is declared but never used.",
        Rationale: "An unused variable makes the reader search for a use that does not exist, and often is the leftover of an unfinished change.",
        Suggestion: "Remove the declaration. If its initializer calls something that must still run, keep the call as a statement of its own.",
        SupportsAutoFix: true,
        DetectionCriteria: "A local declaration whose variable is not referenced anywhere in the enclosing member: not read, not assigned, not captured, not named in nameof. Out variables, pattern variables, deconstructions and loop variables are not reported.",
        SafetyConditions:
        [
            "The variable has no initializer, or the initializer is a constant, 'default', 'this' or a plain read of a local or parameter.",
            "The initializer calls nothing and creates nothing: methods, constructors, properties, indexers and user-defined conversions may have effects or throw.",
            "It is not a 'using' declaration: removing it would skip the Dispose call at the end of the scope.",
            "No comment or preprocessor directive shares the line with the declaration, and no code of the member is switched off by #if (the variable might be used there).",
            "After the removal the whole file still compiles without errors."
        ],
        ExampleBefore: "var total = price * quantity;\nint retries = 3;\nreturn total;",
        ExampleAfter: "var total = price * quantity;\nreturn total;",
        Parameters: new Dictionary<string, string>());

    /// <summary>A declaration of one variable is matched as a statement; in "int a, b;" each variable is matched on its own.</summary>
    public override bool IsMatch(SyntaxNode node) => node switch
    {
        LocalDeclarationStatementSyntax statement => statement.Declaration.Variables.Count == 1,
        VariableDeclaratorSyntax { Parent: VariableDeclarationSyntax { Parent: LocalDeclarationStatementSyntax } declaration } =>
            declaration.Variables.Count > 1,
        _ => false
    };

    protected override bool IsSmell(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var declarator = DeclaratorOf(node);
        if (model.GetDeclaredSymbol(declarator, cancellationToken) is not ILocalSymbol local)
        {
            return false;
        }

        return !ScopeOf(declarator).DescendantNodes()
            .OfType<IdentifierNameSyntax>()
            .Where(name => name.Identifier.ValueText == local.Name)
            .Any(name => RefersTo(name, local, model, cancellationToken));
    }

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        if (!IsSmell(node, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.NoLongerApplicable);
        }

        var declarator = DeclaratorOf(node);
        var statement = (LocalDeclarationStatementSyntax)declarator.Parent!.Parent!;

        if (!statement.UsingKeyword.IsKind(SyntaxKind.None))
        {
            return FixDecision.Unsafe(ReasonCodes.ResourceLifetime);
        }

        if (statement.Declaration.Type is RefTypeSyntax
            || (declarator.Initializer is { } initializer && !IsWithoutEffect(initializer.Value, model, cancellationToken)))
        {
            return FixDecision.Unsafe(ReasonCodes.InitializerHasSideEffects);
        }

        if (SyntaxGuards.ContainsDisabledCode(ScopeOf(declarator)))
        {
            return FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective);
        }

        // A top-level statement is wrapped in a node of its own that cannot stay behind empty.
        if (node is LocalDeclarationStatementSyntax && statement.Parent is not (BlockSyntax or SwitchSectionSyntax))
        {
            return FixDecision.Unsafe(ReasonCodes.NeedsEnclosingBlock);
        }

        // The whole statement is checked in both cases: a comment anywhere in "int a, /* why */ b;" would be at risk.
        return SyntaxGuards.HasCommentOnItsLineOrDirective(statement)
            ? FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective)
            : FixDecision.Safe;
    }

    public override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model) => CodeEdit.Remove();

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node)
    {
        var name = DeclaratorOf(node).Identifier.ValueText;
        return ($"The local variable '{name}' is never used.", new Dictionary<string, string> { ["name"] = name });
    }

    private static VariableDeclaratorSyntax DeclaratorOf(SyntaxNode node) =>
        node as VariableDeclaratorSyntax ?? ((LocalDeclarationStatementSyntax)node).Declaration.Variables[0];

    /// <summary>A local is visible only inside its member; locals of top-level statements are visible in the whole file.</summary>
    private static SyntaxNode ScopeOf(VariableDeclaratorSyntax declarator)
    {
        var member = declarator.Ancestors().OfType<MemberDeclarationSyntax>().First();
        return member is GlobalStatementSyntax ? member.Parent! : member;
    }

    /// <summary>A name that cannot be resolved counts as a use: when in doubt the variable is kept.</summary>
    private static bool RefersTo(IdentifierNameSyntax name, ILocalSymbol local, SemanticModel model, CancellationToken cancellationToken)
    {
        var info = model.GetSymbolInfo(name, cancellationToken);
        return info.Symbol is null
            ? info.CandidateSymbols.IsEmpty || info.CandidateSymbols.Contains(local, SymbolEqualityComparer.Default)
            : SymbolEqualityComparer.Default.Equals(info.Symbol, local);
    }

    /// <summary>
    /// True only for values whose evaluation can neither change anything nor throw, so that dropping it
    /// keeps side effects, exception behaviour and object lifetimes exactly as they were.
    /// </summary>
    private static bool IsWithoutEffect(ExpressionSyntax value, SemanticModel model, CancellationToken cancellationToken)
    {
        // "Money price = 5;" runs a user-defined conversion operator, which is ordinary code.
        if (model.GetConversion(value, cancellationToken).IsUserDefined)
        {
            return false;
        }

        value = BooleanExpressions.StripParentheses(value);
        if (value is ThisExpressionSyntax or DefaultExpressionSyntax || value.IsKind(SyntaxKind.DefaultLiteralExpression)
            || model.GetConstantValue(value, cancellationToken).HasValue)
        {
            return true;
        }

        return value is IdentifierNameSyntax
            && model.GetSymbolInfo(value, cancellationToken).Symbol is ILocalSymbol or IParameterSymbol;
    }
}
