using Microsoft.CodeAnalysis;
using RefactorIQ.Languages.CSharp.Detectors;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// A detector that can also fix what it finds. Only the fixable rules implement this interface;
/// detection-only rules are not forced to carry rewrite methods they cannot support (Interface Segregation).
/// The engine drives the three steps separately so it can re-check safety on a fresh semantic model
/// immediately before every rewrite.
/// </summary>
public interface IRefactoringRule : ICodeSmellDetector
{
    /// <summary>Purely syntactic test: does this node have the shape the rule looks for?</summary>
    bool IsMatch(SyntaxNode node);

    /// <summary>
    /// Semantic preconditions: is rewriting this node safe, or unsafe (and why)? The engine calls this again on a
    /// fresh semantic model right before the fix, so a node that is no longer a smell must not be reported as safe.
    /// </summary>
    FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken);

    /// <summary>Describes the fix for this node. Must be pure: same input, same output, nothing else touched.</summary>
    CodeEdit CreateEdit(SyntaxNode node, SemanticModel model);
}
