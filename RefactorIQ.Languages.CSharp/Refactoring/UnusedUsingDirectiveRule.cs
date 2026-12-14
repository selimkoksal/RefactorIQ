using System.Runtime.CompilerServices;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Text;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// RF011 - a using directive that nothing in the file needs is removed.
/// The rule does not guess: it asks the compiler, which reports every directive that took no part in
/// binding the file (diagnostic CS8019). That covers types, extension methods, LINQ queries and aliases alike.
/// </summary>
public sealed class UnusedUsingDirectiveRule : FixableRuleBase
{
    private const string UnnecessaryUsingDiagnosticId = "CS8019";

    // The compiler's answer is the same for every directive of a file, so it is asked once per semantic model.
    // The table holds no analysis state: an entry disappears together with its (immutable) model.
    private static readonly ConditionalWeakTable<SemanticModel, HashSet<TextSpan>> UnnecessaryDirectives = new();

    public override RuleDescriptor Rule { get; } = new(
        Id: "RF011",
        Name: "Unused Using Directive",
        Category: RuleCategory.Maintainability,
        Severity: Severity.Info,
        Description: "A using directive that no code in this file needs.",
        Rationale: "Unused directives suggest dependencies the file does not have and hide the ones it really has.",
        Suggestion: "Remove the directive.",
        SupportsAutoFix: true,
        DetectionCriteria: "A using directive that the compiler reports as unnecessary (CS8019) when this file is compiled on its own, without implicit global usings. Only this single file is analysed: 'unused' means unused here. A file that does not compile on its own is not judged, because an unresolved name might need the directive.",
        SafetyConditions:
        [
            "The compiler confirms that no name, extension method or query in the file was bound through the directive.",
            "The file compiles without errors before and after the removal.",
            "It is not a 'global using': that directive also serves the other files of a project, which this analysis cannot see.",
            "No comment or preprocessor directive shares the line with the directive.",
            "The file has no code switched off by #if and no cref link in a documentation comment: both may need the directive although the compiler does not count them."
        ],
        ExampleBefore: "using System;\nusing System.Text;\n\npublic class Greeter\n{\n    public string Greet() => String.Empty;\n}",
        ExampleAfter: "using System;\n\npublic class Greeter\n{\n    public string Greet() => String.Empty;\n}",
        Parameters: new Dictionary<string, string>());

    public override bool IsMatch(SyntaxNode node) => node is UsingDirectiveSyntax;

    protected override bool IsSmell(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken) =>
        UnnecessaryDirectives.GetValue(model, current => FindUnnecessaryDirectives(current, cancellationToken)).Contains(node.Span);

    /// <summary>
    /// The file is judged on its own, without the implicit global usings the analysis adds for convenience:
    /// the user's real project may not have them, and then "using System;" is exactly what makes the file compile.
    /// A file that does not compile on its own is not judged at all - an unresolved name might need the directive.
    /// </summary>
    private static HashSet<TextSpan> FindUnnecessaryDirectives(SemanticModel model, CancellationToken cancellationToken)
    {
        var tree = model.SyntaxTree;
        var fileAlone = model.Compilation.RemoveSyntaxTrees(model.Compilation.SyntaxTrees.Where(other => other != tree));
        var diagnostics = fileAlone.GetSemanticModel(tree).GetDiagnostics(cancellationToken: cancellationToken);

        return diagnostics.Any(diagnostic => diagnostic.Severity == DiagnosticSeverity.Error)
            ? []
            : diagnostics.Where(diagnostic => diagnostic.Id == UnnecessaryUsingDiagnosticId)
                .Select(diagnostic => diagnostic.Location.SourceSpan)
                .ToHashSet();
    }

    public override FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken)
    {
        var directive = (UsingDirectiveSyntax)node;
        if (!IsSmell(directive, model, cancellationToken))
        {
            return FixDecision.Unsafe(ReasonCodes.NoLongerApplicable);
        }

        if (!directive.GlobalKeyword.IsKind(SyntaxKind.None))
        {
            return FixDecision.Unsafe(ReasonCodes.AffectsOtherFiles);
        }

        return SyntaxGuards.HasCommentOnItsLineOrDirective(directive) || MayBeNeededByTextTheCompilerSkipped(directive.SyntaxTree.GetRoot(cancellationToken))
            ? FixDecision.Unsafe(ReasonCodes.ContainsCommentOrDirective)
            : FixDecision.Safe;
    }

    /// <summary>
    /// Two places can need a directive without the compiler counting it as used: code switched off by #if,
    /// and "cref" links in documentation comments, which are only resolved when documentation is generated.
    /// </summary>
    private static bool MayBeNeededByTextTheCompilerSkipped(SyntaxNode root) =>
        SyntaxGuards.ContainsDisabledCode(root)
        || root.DescendantNodes(descendIntoTrivia: true).OfType<XmlCrefAttributeSyntax>().Any();

    public override CodeEdit CreateEdit(SyntaxNode node, SemanticModel model) => CodeEdit.Remove();

    protected override (string Message, IReadOnlyDictionary<string, string> Args) Describe(SyntaxNode node)
    {
        var name = ((UsingDirectiveSyntax)node).NamespaceOrType.ToString();
        return ($"The using directive for '{name}' is not needed in this file.", new Dictionary<string, string> { ["name"] = name });
    }
}
