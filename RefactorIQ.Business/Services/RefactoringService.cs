using RefactorIQ.Business.Interfaces;
using RefactorIQ.Business.Mapping;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

/// <summary>
/// Use cases preview / apply / undo.
/// The stored state is: the unchangeable original code + the set of applied suggestions.
/// The refactored code is never edited in place and never taken from the client - every operation
/// recomputes it from the original code with the language module's refactorer.
/// </summary>
public class RefactoringService(
    IOwnedAnalysisReader reader,
    ILanguageRegistry languages,
    IAnalysisRunner runner,
    IUnitOfWork unitOfWork,
    IAuditLogService audit) : IRefactoringService
{
    private const string ModeAll = "all";
    private const string ModeSelected = "selected";

    public async Task<RefactoringPreviewDto> PreviewAsync(int analysisId, RefactorRequest request, CancellationToken cancellationToken)
    {
        var analysis = await reader.GetAsync(analysisId, cancellationToken);
        OwnedAnalysisReader.EnsureVersion(analysis, request.ExpectedVersion, required: false);

        var plan = await ComputeAsync(analysis, request, cancellationToken);

        return new RefactoringPreviewDto(
            CurrentCode(analysis), plan.Outcome.RefactoredSource, plan.Changed, plan.Fixes, plan.Passes,
            plan.Outcome.ReachedFixedPoint, plan.Validation, analysis.Version, plan.Hash);
    }

    public async Task<RefactoringResultDto> ApplyAsync(int analysisId, RefactorRequest request, CancellationToken cancellationToken)
    {
        var analysis = await reader.GetAsync(analysisId, cancellationToken);
        OwnedAnalysisReader.EnsureVersion(analysis, request.ExpectedVersion, required: true);
        await audit.WriteAsync(AuditAction.RefactoringRequested, true, entityType: nameof(Analysis), entityId: analysis.Id);

        // Recomputed on the server; code or positions sent by the client are never trusted.
        var plan = await ComputeAsync(analysis, request, cancellationToken);
        if (request.PreviewHash is not null && !string.Equals(request.PreviewHash, plan.Hash, StringComparison.Ordinal))
        {
            throw new ConflictException(
                ErrorCodes.StalePreview, "The preview no longer matches what would be applied. Create a new preview.");
        }

        if (plan.Changed)
        {
            await ValidateIndependentlyAsync(analysis, plan.Outcome.RefactoredSource, cancellationToken);
        }

        var rejectedCount = RecordFixes(analysis, plan, request.Mode == ModeAll);
        var appliedCount = plan.Changed ? plan.Fixes.Count(fix => fix.Status == nameof(FixStatus.Applied)) : 0;

        if (plan.Changed || rejectedCount > 0)
        {
            // Touching the analysis row makes the version check cover its findings and suggestions as well.
            analysis.UpdatedAtUtc = DateTime.UtcNow;
            await unitOfWork.SaveChangesAsync(cancellationToken); // one transaction; 409 if the row changed meanwhile

            await audit.WriteAsync(
                plan.Changed ? AuditAction.RefactoringApplied : AuditAction.RefactoringRejected,
                plan.Changed,
                $"{request.Mode}: {appliedCount} applied, {rejectedCount} rejected",
                nameof(Analysis),
                analysis.Id);
        }

        return new RefactoringResultDto(
            AnalysisMapper.ToDetail(analysis), plan.Changed, appliedCount, rejectedCount, plan.Fixes,
            plan.Passes, plan.Outcome.ReachedFixedPoint, plan.Validation);
    }

    public async Task<RefactoringResultDto> UndoAsync(int analysisId, UndoRequest request, CancellationToken cancellationToken)
    {
        var analysis = await reader.GetAsync(analysisId, cancellationToken);
        OwnedAnalysisReader.EnsureVersion(analysis, request.ExpectedVersion, required: true);

        if (analysis.CurrentBatch == 0)
        {
            throw new ConflictException(ErrorCodes.NothingToUndo, "There is no applied refactoring to undo.");
        }

        // Take back everything the latest apply operation did...
        var batch = analysis.CurrentBatch;
        foreach (var smell in analysis.CodeSmells)
        {
            foreach (var suggestion in smell.Suggestions.Where(suggestion => suggestion.AppliedBatch == batch))
            {
                suggestion.AppliedStatus = RefactoringStatus.Pending;
                suggestion.ValidationStatus = ValidationStatus.NotValidated;
                suggestion.AppliedBatch = null;
                suggestion.AppliedAtUtc = null;
                smell.Status = SmellStatus.Open;
            }
        }

        analysis.CurrentBatch = batch - 1;
        analysis.CleanupApplied = false;
        analysis.FollowUpFixCount = 0;

        // ...and rebuild the code from the original with the suggestions that are still applied.
        var remaining = AppliedSmells(analysis);
        ValidationReportDto validation;
        if (remaining.Count == 0)
        {
            analysis.RefactoredCode = null;
            validation = new ValidationReportDto(StageNotRun, StageNotRun, StageNotRun, []);
        }
        else
        {
            var outcome = await RefactorAsync(analysis, remaining.Select(ToTarget).ToList(), cancellationToken);
            analysis.RefactoredCode = outcome.RefactoredSource;
            validation = ToValidation(outcome, []);
        }

        analysis.UpdatedAtUtc = DateTime.UtcNow;
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await audit.WriteAsync(AuditAction.RefactoringUndone, true, $"batch {batch}", nameof(Analysis), analysis.Id);

        return new RefactoringResultDto(AnalysisMapper.ToDetail(analysis), true, 0, 0, [], 0, true, validation);
    }

    // ------------------------------------------------------------------ computing

    private sealed record Plan(
        RefactoringOutcome Outcome,
        bool Changed,
        string Hash,
        IReadOnlyList<FixResultDto> Fixes,
        IReadOnlyList<(FixResult Fix, CodeSmell Smell)> NewFixes,
        ValidationReportDto Validation)
    {
        /// <summary>Passes that produced something new; a recomputation of the stored state counts as none.</summary>
        public int Passes => Changed ? Outcome.Passes : 0;
    }

    private async Task<Plan> ComputeAsync(Analysis analysis, RefactorRequest request, CancellationToken cancellationToken)
    {
        if (analysis.SourceStatus != SourceStatus.Valid)
        {
            // Code that does not compile cannot be validated after a change, so it is never refactored.
            throw new ConflictException(
                ErrorCodes.RefactoringUnavailable, "Automatic refactoring is only available for source code that compiles.");
        }

        // "all" (now, or already applied earlier) = every safe fix, repeated until nothing is left.
        // "selected" = the fixes applied so far plus the ones chosen now.
        IReadOnlyList<FixTarget>? targets = request.Mode switch
        {
            ModeAll => null,
            ModeSelected when analysis.CleanupApplied => null,
            ModeSelected => AppliedSmells(analysis).Concat(ResolveSelection(analysis, request.SmellIds)).Distinct().Select(ToTarget).ToList(),
            _ => throw new RequestValidationException(ErrorCodes.ValidationFailed, "Mode must be 'all' or 'selected'.")
        };

        var outcome = await RefactorAsync(analysis, targets, cancellationToken);
        var changed = !string.Equals(outcome.RefactoredSource, CurrentCode(analysis), StringComparison.Ordinal);

        // Findings are addressed by rule + position in the original code (only first-pass fixes have one).
        var smellsByTarget = analysis.CodeSmells.ToDictionary(ToTarget);
        var newFixes = new List<(FixResult Fix, CodeSmell Smell)>();
        var fixDtos = new List<FixResultDto>();
        foreach (var fix in outcome.Fixes)
        {
            var smell = fix.Pass == 1 ? smellsByTarget.GetValueOrDefault(new FixTarget(fix.RuleId, fix.SpanStart, fix.SpanLength)) : null;
            if (smell is { Status: SmellStatus.Fixed } || (smell is null && !changed))
            {
                continue; // already part of the current state - not news for the user
            }

            if (smell is not null)
            {
                newFixes.Add((fix, smell));
            }

            fixDtos.Add(new FixResultDto(fix.RuleId, smell?.Id, fix.Line, fix.Status.ToString(), fix.ReasonCode, fix.Before, fix.After, fix.Pass));
        }

        // Ties the preview to this analysis version and to the exact resulting code.
        var hash = SourceText.Hash($"{analysis.Id}:{analysis.Version}:{outcome.RefactoredSource}");
        return new Plan(outcome, changed, hash, fixDtos, newFixes, ToValidation(outcome, fixDtos));
    }

    private Task<RefactoringOutcome> RefactorAsync(Analysis analysis, IReadOnlyList<FixTarget>? targets, CancellationToken cancellationToken)
    {
        var refactorer = languages.GetRequired(analysis.Language).Refactorer;
        var request = new RefactoringRequest(analysis.OriginalCode, targets);
        return runner.RunAsync(token => refactorer.Refactor(request, token), cancellationToken);
    }

    /// <summary>
    /// Defence in depth: the engine already validated every step; before anything is stored the final
    /// text is checked once more by the validator, independently of the engine that produced it.
    /// </summary>
    private async Task ValidateIndependentlyAsync(Analysis analysis, string refactoredCode, CancellationToken cancellationToken)
    {
        var validator = languages.GetRequired(analysis.Language).Validator;
        var report = await runner.RunAsync(token => validator.Validate(refactoredCode, token), cancellationToken);
        if (report.SyntaxValid && report.CompilationValid)
        {
            return;
        }

        await audit.WriteAsync(AuditAction.ValidationFailed, false, "Refactored code failed validation; nothing was stored.", nameof(Analysis), analysis.Id);
        throw new ConflictException(
            ErrorCodes.RefactoringUnavailable, "The refactored code did not pass validation. Nothing was changed.");
    }

    // ------------------------------------------------------------------ state changes

    /// <summary>Writes the outcome of an apply operation into the entities. Returns the number of rejected fixes.</summary>
    private static int RecordFixes(Analysis analysis, Plan plan, bool isAll)
    {
        var now = DateTime.UtcNow;
        var rejectedCount = 0;

        if (plan.Changed)
        {
            analysis.CurrentBatch++; // everything applied now can be undone together
            analysis.RefactoredCode = plan.Outcome.RefactoredSource;
            analysis.CleanupApplied = isAll || analysis.CleanupApplied;
            analysis.FollowUpFixCount = plan.Outcome.Fixes.Count(fix => fix.Status == FixStatus.Applied && fix.Pass > 1);
        }

        foreach (var (fix, smell) in plan.NewFixes)
        {
            var suggestion = smell.Suggestions.First();
            if (fix.Status == FixStatus.Applied && plan.Changed)
            {
                suggestion.AppliedStatus = RefactoringStatus.Applied;
                suggestion.ValidationStatus = ValidationStatus.Passed;
                suggestion.FailureReason = null;
                suggestion.AppliedBatch = analysis.CurrentBatch;
                suggestion.AppliedAtUtc = now;
                smell.Status = SmellStatus.Fixed;
            }
            else if (fix.Status != FixStatus.Applied)
            {
                suggestion.AppliedStatus = RefactoringStatus.Rejected;
                suggestion.ValidationStatus = ValidationStatus.Failed;
                suggestion.FailureReason = fix.ReasonCode;
                rejectedCount++;
            }
        }

        return rejectedCount;
    }

    private static List<CodeSmell> ResolveSelection(Analysis analysis, IReadOnlyList<int>? smellIds)
    {
        if (smellIds is null || smellIds.Count == 0)
        {
            throw new RequestValidationException(ErrorCodes.InvalidSelection, "Select at least one finding.");
        }

        var smellsById = analysis.CodeSmells.ToDictionary(smell => smell.Id);
        var selected = new List<CodeSmell>();
        foreach (var id in smellIds.Distinct())
        {
            // Ids of other analyses (or other users) are simply unknown here.
            if (!smellsById.TryGetValue(id, out var smell) || !smell.IsAutoFixable)
            {
                throw new RequestValidationException(
                    ErrorCodes.InvalidSelection, "The selection contains a finding that does not exist or has no automatic fix.");
            }

            selected.Add(smell);
        }

        return selected;
    }

    private static List<CodeSmell> AppliedSmells(Analysis analysis) =>
        AnalysisMapper.Ordered(analysis.CodeSmells.Where(smell => smell.Status == SmellStatus.Fixed)).ToList();

    private static FixTarget ToTarget(CodeSmell smell) => new(smell.RuleId, smell.SpanStart, smell.SpanLength);

    private static string CurrentCode(Analysis analysis) => analysis.RefactoredCode ?? analysis.OriginalCode;

    // ------------------------------------------------------------------ validation report

    private const string StagePassed = "Passed";
    private const string StageFailed = "Failed";
    private const string StageNotRun = "NotRun";

    /// <summary>Reports only checks that really ran; a stage without a result is "NotRun".</summary>
    private static ValidationReportDto ToValidation(RefactoringOutcome outcome, IReadOnlyList<FixResultDto> fixes)
    {
        var report = outcome.Validation;
        var syntax = report.SyntaxValid ? StagePassed : StageFailed;
        var compilation = !report.SyntaxValid ? StageNotRun : report.CompilationValid ? StagePassed : StageFailed;
        var semantic = fixes.Any(fix => fix.Status == nameof(FixStatus.Applied)) ? StagePassed
            : fixes.Count > 0 ? StageFailed
            : StageNotRun;

        return new ValidationReportDto(syntax, compilation, semantic, report.Diagnostics.Select(AnalysisMapper.ToDto).ToList());
    }
}
