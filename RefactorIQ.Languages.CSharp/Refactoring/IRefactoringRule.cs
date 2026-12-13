using Microsoft.CodeAnalysis;
using RefactorIQ.Languages.CSharp.Detectors;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// A detector that can also fix what it finds. Only the three fixable rules implement this interface;
/// detection-only rules are not forced to carry rewrite methods they cannot support (Interface Segregation).
/// The engine drives the three steps separately so it can re-check safety on a fresh semantic model
/// immediately before every rewrite.
/// </summary>
public interface IRefactoringRule : ICodeSmellDetector
{
    /// <summary>Purely syntactic test: does this node have the shape the rule looks for?</summary>
    bool IsMatch(SyntaxNode node);

    /// <summary>Semantic preconditions: is rewriting this node safe, unsafe (and why), or not a smell at all?</summary>
    FixDecision Evaluate(SyntaxNode node, SemanticModel model, CancellationToken cancellationToken);

    /// <summary>Builds the replacement node. Must be pure: same input, same output, nothing else touched.</summary>
    SyntaxNode CreateReplacement(SyntaxNode node, SemanticModel model);
}
