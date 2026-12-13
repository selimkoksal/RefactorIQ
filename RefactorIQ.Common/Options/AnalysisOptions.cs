namespace RefactorIQ.Common.Options;

/// <summary>
/// Central configuration of rule thresholds and resource limits (bound from the "Analysis" configuration section).
/// The thresholds are explainable heuristics chosen by this project, not universal truths.
/// </summary>
public sealed class AnalysisOptions
{
    public const string SectionName = "Analysis";

    /// <summary>RF004: a method with more meaningful lines than this is reported.</summary>
    public int LongMethodMaxLines { get; set; } = 30;

    /// <summary>RF005: a parameter list longer than this is reported.</summary>
    public int MaxParameters { get; set; } = 4;

    /// <summary>RF007: control-flow nesting deeper than this is reported.</summary>
    public int MaxNestingDepth { get; set; } = 3;

    /// <summary>RF006: numeric values that are never considered magic.</summary>
    public double[] MagicNumberAllowedValues { get; set; } = [-1, 0, 1];

    /// <summary>Upper bound for "apply all" passes; guards against endless rewriting.</summary>
    public int MaxFixedPointPasses { get; set; } = 10;

    /// <summary>Largest accepted source, in characters.</summary>
    public int MaxSourceLength { get; set; } = 200_000;

    /// <summary>Wall-clock limit for one analysis or refactoring request.</summary>
    public int AnalysisTimeoutSeconds { get; set; } = 15;

    /// <summary>Deepest accepted syntax tree; deeper input is rejected as too complex.</summary>
    public int MaxSyntaxDepth { get; set; } = 250;

    /// <summary>
    /// Deepest accepted nesting of brackets in the raw text, checked before parsing so that the parser
    /// cannot run out of stack. Generous on purpose: brackets inside strings and comments count as well.
    /// </summary>
    public int MaxBracketNesting { get; set; } = 500;

    /// <summary>Largest number of findings kept for one analysis.</summary>
    public int MaxFindings { get; set; } = 2_000;

    /// <summary>How many analyses may run at the same time.</summary>
    public int MaxConcurrentAnalyses { get; set; } = 4;
}
