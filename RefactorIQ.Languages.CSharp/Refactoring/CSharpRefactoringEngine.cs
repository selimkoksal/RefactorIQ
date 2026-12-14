using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.Extensions.Options;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Common.Options;
using RefactorIQ.Languages.CSharp.Analysis;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Languages.CSharp.Refactoring.Safety;

namespace RefactorIQ.Languages.CSharp.Refactoring;

/// <summary>
/// Applies the registered refactoring rules safely:
///   1. candidates are found in a fixed order (deterministic),
///   2. every fix is applied alone, on the current tree, after its preconditions are re-checked,
///   3. every fix is validated (structure, meaning, compiler) and rolled back if any check fails,
///   4. "apply all" repeats until nothing is left to fix (fixed point), so a second run changes nothing (idempotent).
/// The engine knows only the IRefactoringRule abstraction; new rules are picked up without changing it.
/// </summary>
public sealed class CSharpRefactoringEngine(
    IEnumerable<IRefactoringRule> rules,
    CSharpAnalysisContextFactory contextFactory,
    IOptions<AnalysisOptions> options) : ICodeRefactorer
{
    private const string TargetAnnotationKind = "RefactorIQ.Target";
    private const string StepAnnotationKind = "RefactorIQ.Step";

    // Rules always run in the same order, whatever order they were registered in.
    private readonly IReadOnlyList<IRefactoringRule> _rules = rules.OrderBy(rule => rule.Rule.Id, StringComparer.Ordinal).ToList();
    private readonly int _maxPasses = options.Value.MaxFixedPointPasses;

    public RefactoringOutcome Refactor(RefactoringRequest request, CancellationToken cancellationToken) =>
        LargeStackRunner.Run(() => RefactorCore(request, cancellationToken));

    private RefactoringOutcome RefactorCore(RefactoringRequest request, CancellationToken cancellationToken)
    {
        var original = contextFactory.Create(request.Source, cancellationToken);

        // Code that does not compile cannot be validated after a change, so it is never rewritten.
        if (original.HasSyntaxErrors)
        {
            return Unchanged(original, request, ReasonCodes.SourceHasSyntaxErrors);
        }

        if (original.CompilationErrors.Count > 0)
        {
            return Unchanged(original, request, ReasonCodes.SourceHasCompilationErrors);
        }

        var context = original;
        var fixes = new List<FixResult>();
        var pass = 1;
        var passesWithChanges = 0;
        var reachedFixedPoint = true;

        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();

            var candidates = FindCandidates(context);
            var selected = pass == 1 && request.Targets is not null
                ? SelectRequestedTargets(context, candidates, request.Targets, fixes)
                : candidates.Where(candidate => candidate.Smell.Fix.Safety == FixSafety.Safe).ToList();

            if (selected.Count == 0)
            {
                break;
            }

            var (nextContext, appliedCount) = ApplyPass(context, selected, pass, fixes, cancellationToken);
            context = nextContext;
            passesWithChanges += appliedCount > 0 ? 1 : 0;

            // A request for specific findings is a single pass; only "apply all" iterates.
            if (request.Targets is not null || appliedCount == 0)
            {
                break;
            }

            if (pass == _maxPasses)
            {
                reachedFixedPoint = !FindCandidates(context).Any(candidate => candidate.Smell.Fix.Safety == FixSafety.Safe);
                break;
            }

            pass++;
        }

        // Final gate on the complete result. If the whole file no longer compiles, nothing is kept.
        var finalValidation = CSharpCodeValidator.Validate(context);
        if (!finalValidation.SyntaxValid || !finalValidation.CompilationValid)
        {
            var rejected = fixes
                .Select(fix => fix.Status == FixStatus.Applied
                    ? fix with { Status = FixStatus.Rejected, ReasonCode = ReasonCodes.CompilationValidationFailed, After = null }
                    : fix)
                .ToList();
            return new RefactoringOutcome(request.Source, false, rejected, 0, false, CSharpCodeValidator.Validate(original));
        }

        var refactoredSource = context.Root.ToFullString();
        return new RefactoringOutcome(
            refactoredSource,
            !string.Equals(refactoredSource, request.Source, StringComparison.Ordinal),
            fixes,
            passesWithChanges,
            reachedFixedPoint,
            finalValidation);
    }

    /// <summary>All fixable smells of the current tree, in one well-defined order.</summary>
    private List<Candidate> FindCandidates(CSharpAnalysisContext context) =>
        _rules
            .SelectMany(rule => rule.Detect(context).Select(smell => new Candidate(rule, smell)))
            .OrderBy(candidate => candidate.Smell.Span.Start)
            .ThenBy(candidate => candidate.Smell.Span.Length)
            .ThenBy(candidate => candidate.Rule.Rule.Id, StringComparer.Ordinal)
            .ToList();

    /// <summary>Maps the findings chosen by the caller to candidates; anything that cannot be fixed is recorded with its reason.</summary>
    private static List<Candidate> SelectRequestedTargets(
        CSharpAnalysisContext context,
        List<Candidate> candidates,
        IReadOnlyCollection<FixTarget> targets,
        List<FixResult> fixes)
    {
        var selected = new List<Candidate>();
        foreach (var target in targets.Distinct())
        {
            var candidate = candidates.FirstOrDefault(c =>
                c.Rule.Rule.Id == target.RuleId && c.Smell.Span.Start == target.SpanStart && c.Smell.Span.Length == target.SpanLength);

            if (candidate is not null && candidate.Smell.Fix.Safety == FixSafety.Safe)
            {
                selected.Add(candidate);
                continue;
            }

            var line = context.Tree.GetText().Lines.GetLinePosition(Math.Min(target.SpanStart, context.Tree.Length)).Line + 1;
            var reason = candidate?.Smell.Fix.ReasonCode ?? ReasonCodes.TargetNotFound;
            fixes.Add(new FixResult(target.RuleId, target.SpanStart, target.SpanLength, line, FixStatus.Rejected, reason, null, null, 1));
        }

        return selected;
    }

    private (CSharpAnalysisContext Context, int AppliedCount) ApplyPass(
        CSharpAnalysisContext context,
        List<Candidate> selected,
        int pass,
        List<FixResult> fixes,
        CancellationToken cancellationToken)
    {
        // Positions change as soon as the first fix is applied. Each target node therefore gets a unique
        // annotation; annotations travel with the node, so later steps can still find it in the new tree.
        // Two rules may report the same node; it still gets exactly one annotation.
        var annotations = selected
            .Select(candidate => candidate.Smell.Node)
            .Distinct()
            .ToDictionary(node => node, _ => new SyntaxAnnotation(TargetAnnotationKind));
        var annotatedRoot = context.Root.ReplaceNodes(
            annotations.Keys,
            (originalNode, rewrittenNode) => rewrittenNode.WithAdditionalAnnotations(annotations[originalNode]));
        context = contextFactory.WithRoot(context, annotatedRoot);

        // Inner nodes first: when fixes overlap (a comparison inside a redundant if-else),
        // the inner one is applied before the outer one is re-examined.
        var ordered = selected
            .OrderBy(candidate => candidate.Smell.Span.End)
            .ThenBy(candidate => candidate.Smell.Span.Length)
            .ThenBy(candidate => candidate.Rule.Rule.Id, StringComparer.Ordinal);

        var appliedCount = 0;
        foreach (var candidate in ordered)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var (nextContext, result) = ApplyStep(context, candidate, annotations[candidate.Smell.Node], pass, cancellationToken);
            fixes.Add(result);

            if (result.Status == FixStatus.Applied)
            {
                context = nextContext; // keep the change
                appliedCount++;
            }
            // Otherwise 'context' is simply not replaced: trees are immutable, so this is the rollback.
        }

        return (context, appliedCount);
    }

    private (CSharpAnalysisContext Context, FixResult Result) ApplyStep(
        CSharpAnalysisContext context,
        Candidate candidate,
        SyntaxAnnotation annotation,
        int pass,
        CancellationToken cancellationToken)
    {
        var rule = candidate.Rule;
        var smell = candidate.Smell;
        var line = smell.Node.SyntaxTree.GetLineSpan(smell.Span).StartLinePosition.Line + 1;

        FixResult Result(FixStatus status, string? reason, string? before, string? after) =>
            new(rule.Rule.Id, smell.Span.Start, smell.Span.Length, line, status, reason, before, after, pass);

        // An earlier fix in this pass may have removed or reshaped the node.
        var node = context.Root.GetAnnotatedNodes(annotation).SingleOrDefault();
        if (node is null || !rule.IsMatch(node))
        {
            return (context, Result(FixStatus.NotApplicable, ReasonCodes.NoLongerApplicable, null, null));
        }

        // Preconditions are evaluated again on the semantic model of the *current* tree.
        var decision = rule.Evaluate(node, context.Model, cancellationToken);
        if (decision.Safety != FixSafety.Safe)
        {
            return (context, Result(FixStatus.Rejected, decision.ReasonCode, node.ToString(), null));
        }

        var edit = rule.CreateEdit(node, context.Model);

        // A removal leaves no value behind, so there is no value type to compare in that case.
        IReadOnlyList<SyntaxNode> valueNodes = edit.Replacement.Count == 0 ? [] : [node];
        var before = SemanticSafetyVerifier.Capture(valueNodes, edit.Preserved, context.Model, cancellationToken);

        var stepAnnotation = new SyntaxAnnotation(StepAnnotationKind);
        var newRoot = ApplyEdit(context.Root, node, edit, stepAnnotation);
        if (newRoot is null)
        {
            return (context, Result(FixStatus.Rejected, ReasonCodes.StructuralValidationFailed, node.ToString(), null));
        }

        var candidateContext = contextFactory.WithRoot(context, newRoot);
        var failure = ValidateStep(candidateContext, stepAnnotation, before, cancellationToken);
        return failure is null
            ? (candidateContext, Result(FixStatus.Applied, null, node.ToString(), edit.DisplayText))
            : (context, Result(FixStatus.Rejected, failure, node.ToString(), null));
    }

    /// <summary>
    /// Performs the edit on the tree. Every new node is marked so that it can be found again for validation.
    /// Returns null when the tree cannot take the edit (several statements where only one is allowed).
    /// </summary>
    private static SyntaxNode? ApplyEdit(SyntaxNode root, SyntaxNode node, CodeEdit edit, SyntaxAnnotation stepAnnotation)
    {
        var replacement = edit.Replacement.Select(newNode => newNode.WithAdditionalAnnotations(stepAnnotation)).ToList();
        try
        {
            return replacement.Count switch
            {
                0 => RemoveWithItsLine(root, node),
                1 => root.ReplaceNode(node, replacement[0]),
                _ => root.ReplaceNode(node, replacement)
            };
        }
        catch (Exception exception) when (exception is InvalidOperationException or ArgumentException)
        {
            // Roslyn refuses edits the tree cannot hold (a statement list where one statement must stand, a node that must exist).
            return null;
        }
    }

    /// <summary>
    /// Deletes the node together with its own line (indentation, line break). Whatever stands on the lines
    /// above it - blank lines, comments - is not part of the node's line and is handed to the next token.
    /// </summary>
    private static SyntaxNode? RemoveWithItsLine(SyntaxNode root, SyntaxNode node)
    {
        var leading = node.GetLeadingTrivia();
        var lastLineBreak = leading.LastOrDefault(trivia => trivia.IsKind(SyntaxKind.EndOfLineTrivia));
        var linesAbove = leading.Take(leading.IndexOf(lastLineBreak) + 1).ToList();
        if (linesAbove.Count == 0)
        {
            return root.RemoveNode(node, SyntaxRemoveOptions.KeepNoTrivia);
        }

        var tracked = root.TrackNodes(node);
        var nextToken = tracked.GetCurrentNode(node)!.GetLastToken().GetNextToken();
        var withLinesKept = tracked.ReplaceToken(nextToken, nextToken.WithLeadingTrivia(linesAbove.Concat(nextToken.LeadingTrivia)));
        return withLinesKept.RemoveNode(withLinesKept.GetCurrentNode(node)!, SyntaxRemoveOptions.KeepNoTrivia);
    }

    /// <summary>Returns null when the rewritten tree passes every check, otherwise the reason code of the first failure.</summary>
    private static string? ValidateStep(
        CSharpAnalysisContext candidate,
        SyntaxAnnotation stepAnnotation,
        SemanticSnapshot before,
        CancellationToken cancellationToken)
    {
        // 1. Syntax + structure: the printed text must parse without errors and parse back to the same tree.
        //    This catches precedence mistakes such as printing "!a && b" for a tree that means "!(a && b)".
        var reparsed = CSharpAnalysisContextFactory.Parse(candidate.Root.ToFullString(), cancellationToken);
        if (candidate.HasSyntaxErrors
            || reparsed.GetDiagnostics(cancellationToken).Any(diagnostic => diagnostic.Severity == DiagnosticSeverity.Error)
            || !reparsed.GetRoot(cancellationToken).IsEquivalentTo(candidate.Root))
        {
            return ReasonCodes.StructuralValidationFailed;
        }

        // 2. Meaning: the new code must bind to the same types, symbols and overloads, in the same order.
        var newNodes = candidate.Root.GetAnnotatedNodes(stepAnnotation).OrderBy(node => node.SpanStart).ToList();
        var after = SemanticSafetyVerifier.Capture(newNodes, newNodes, candidate.Model, cancellationToken);
        if (!before.Matches(after))
        {
            return ReasonCodes.SemanticMismatch;
        }

        // 3. Compiler: the member that contains the change must still be free of errors. A removal leaves no
        //    new node to start from, so the whole file is checked in that case.
        //    (The whole file is compiled once more when all steps are done.)
        var scope = newNodes.FirstOrDefault()?.AncestorsAndSelf().OfType<MemberDeclarationSyntax>().FirstOrDefault()
            ?? (SyntaxNode)candidate.Root;
        var hasErrors = candidate.Model
            .GetDiagnostics(scope.Span, cancellationToken)
            .Any(diagnostic => diagnostic.Severity == DiagnosticSeverity.Error);

        return hasErrors ? ReasonCodes.CompilationValidationFailed : null;
    }

    private static RefactoringOutcome Unchanged(CSharpAnalysisContext context, RefactoringRequest request, string reasonCode)
    {
        var lines = context.Tree.GetText().Lines;
        var rejected = (request.Targets ?? [])
            .Select(target => new FixResult(
                target.RuleId,
                target.SpanStart,
                target.SpanLength,
                lines.GetLinePosition(Math.Min(target.SpanStart, context.Tree.Length)).Line + 1,
                FixStatus.Rejected,
                reasonCode,
                null,
                null,
                1))
            .ToList();

        return new RefactoringOutcome(request.Source, false, rejected, 0, false, CSharpCodeValidator.Validate(context));
    }

    private sealed record Candidate(IRefactoringRule Rule, DetectedSmell Smell);
}
