using Microsoft.CodeAnalysis;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// What a fix does to the node its rule matched. A plain value object: the rule describes the change,
/// the engine performs and validates it. Three shapes cover every rule:
/// one replacement node (a rewrite), none (the node is removed) or several (a statement is unfolded).
/// </summary>
/// <param name="Replacement">The nodes that take the place of the matched node, in source order.</param>
/// <param name="Preserved">
/// The parts of the matched node whose meaning must survive the fix. The engine compares what the compiler
/// bound inside them before the fix with what it binds inside <paramref name="Replacement"/> afterwards.
/// Anything outside is code the rule removes on purpose (a cast's type name, an unused declaration).
/// </param>
public sealed record CodeEdit(IReadOnlyList<SyntaxNode> Replacement, IReadOnlyList<SyntaxNode> Preserved)
{
    /// <summary>The matched node becomes <paramref name="replacement"/>; everything it meant must be kept.</summary>
    public static CodeEdit Substitute(SyntaxNode matched, SyntaxNode replacement) => new([replacement], [matched]);

    /// <summary>The matched node becomes <paramref name="replacement"/>; only <paramref name="preserved"/> must keep its meaning.</summary>
    public static CodeEdit SubstituteKeeping(SyntaxNode preserved, SyntaxNode replacement) => new([replacement], [preserved]);

    /// <summary>The matched statement becomes several statements; everything it meant must be kept.</summary>
    public static CodeEdit Unfold(SyntaxNode matched, IReadOnlyList<SyntaxNode> replacement) => new(replacement, [matched]);

    /// <summary>The matched node is deleted together with its own line; the lines above it stay. Nothing of the node is kept.</summary>
    public static CodeEdit Remove() => new([], []);

    /// <summary>The text shown to the user as the suggested result (empty for a removal).</summary>
    public string DisplayText => Replacement.Count == 1
        ? Replacement[0].ToString()
        : string.Concat(Replacement.Select(node => node.ToFullString())).Trim();
}
