using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Text;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp.Analysis;

namespace RefactorIQ.Languages.CSharp.Detectors;

/// <summary>
/// Strategy interface: one implementation per code smell. The analyzer receives all registered
/// detectors and never knows the concrete classes, so a new rule is added without changing it (Open/Closed).
/// Contract every implementation must honour (Liskov): no side effects, no exceptions for "nothing found",
/// results depend only on the context, and returned spans lie inside the analysed tree.
/// </summary>
public interface ICodeSmellDetector
{
    RuleDescriptor Rule { get; }

    IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context);
}

/// <summary>How an automatic fix for a detected smell is judged.</summary>
public enum FixSafety
{
    /// <summary>All preconditions are verified; the fix may be applied.</summary>
    Safe,

    /// <summary>The smell is reported, but safety could not be verified, so no fix is offered.</summary>
    Unsafe,

    /// <summary>The rule has no automatic fix; the developer must refactor manually.</summary>
    Manual,

    /// <summary>The code only looks like the pattern; it is not reported at all.</summary>
    NotApplicable
}

public readonly record struct FixDecision(FixSafety Safety, string? ReasonCode)
{
    public static readonly FixDecision Safe = new(FixSafety.Safe, null);
    public static readonly FixDecision Manual = new(FixSafety.Manual, ReasonCodes.ManualRefactoringRequired);
    public static readonly FixDecision NotApplicable = new(FixSafety.NotApplicable, null);

    public static FixDecision Unsafe(string reasonCode) => new(FixSafety.Unsafe, reasonCode);
}

/// <summary>A finding in Roslyn terms. It stays inside the C# module and is mapped to CodeSmellFinding at the boundary.</summary>
public sealed record DetectedSmell(
    SyntaxNode Node,
    TextSpan Span,
    string Message,
    IReadOnlyDictionary<string, string> MessageArgs,
    FixDecision Fix,
    string? SuggestedText = null);
