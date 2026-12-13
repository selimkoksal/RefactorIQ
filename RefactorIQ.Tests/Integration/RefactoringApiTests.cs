using System.Net;
using System.Text;
using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>Preview, apply and undo through the API: stored state, idempotence and stale-request handling.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class RefactoringApiTests(IntegrationFixture fixture)
{
    private static RefactorRequest All(uint? version = null, string? previewHash = null) => new("all", null, version, previewHash);

    private static RefactorRequest Selected(uint? version, params int[] smellIds) => new("selected", smellIds, version, null);

    private static string Url(int analysisId, string operation) => $"/api/analyses/{analysisId}/refactor/{operation}";

    [Fact]
    public async Task Preview_computes_the_result_but_stores_nothing()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("IdempotenceExample.cs"));

        var preview = await (await session.Client.PostAsync(Url(analysis.Id, "preview"), All())).ReadAsync<RefactoringPreviewDto>();
        var afterwards = await (await session.Client.GetAsync($"/api/analyses/{analysis.Id}")).ReadAsync<AnalysisDetailDto>();

        Assert.True(preview.Changed);
        Assert.Equal(analysis.OriginalCode, preview.CurrentCode);
        Assert.NotEqual(preview.CurrentCode, preview.PreviewCode);
        Assert.Equal(2, preview.Passes);
        Assert.True(preview.ReachedFixedPoint);
        Assert.Equal(("Passed", "Passed", "Passed"),
            (preview.Validation.SyntaxValidation, preview.Validation.CompilationValidation, preview.Validation.SemanticPreconditions));

        Assert.Equal(analysis.Version, afterwards.Version);
        Assert.Null(afterwards.RefactoredCode);
        Assert.All(afterwards.Smells, smell => Assert.Equal("Open", smell.Status));
    }

    [Fact]
    public async Task Apply_stores_exactly_what_the_preview_showed()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("IdempotenceExample.cs"));
        var preview = await (await session.Client.PostAsync(Url(analysis.Id, "preview"), All())).ReadAsync<RefactoringPreviewDto>();

        var result = await (await session.Client.PostAsync(Url(analysis.Id, "apply"), All(preview.Version, preview.PreviewHash)))
            .ReadAsync<RefactoringResultDto>();

        Assert.True(result.Changed);
        Assert.Equal(preview.PreviewCode, result.Analysis.RefactoredCode);
        Assert.Equal(analysis.OriginalCode, result.Analysis.OriginalCode); // the original is never modified
        Assert.Equal(0, result.RejectedCount);
        Assert.Equal(1, result.Analysis.FollowUpFixCount);                 // the fix that only became possible in pass 2
        Assert.True(result.Analysis.CanUndo);
        Assert.NotEqual(analysis.Version, result.Analysis.Version);
        Assert.All(result.Analysis.Smells, smell =>
        {
            Assert.Equal("Fixed", smell.Status);
            var suggestion = Assert.Single(smell.Suggestions);
            Assert.Equal(("Applied", "Passed"), (suggestion.AppliedStatus, suggestion.ValidationStatus));
            Assert.NotNull(suggestion.AppliedAtUtc);
        });

        await using var context = fixture.CreateContext();
        var stored = await context.Analyses.SingleAsync(candidate => candidate.Id == analysis.Id);
        Assert.Equal(preview.PreviewCode, stored.RefactoredCode);
        Assert.Equal(1, stored.CurrentBatch);
    }

    [Fact]
    public async Task Applying_everything_twice_changes_nothing_the_second_time()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("IdempotenceExample.cs"));
        var first = await (await session.Client.PostAsync(Url(analysis.Id, "apply"), All(analysis.Version))).ReadAsync<RefactoringResultDto>();

        var second = await (await session.Client.PostAsync(Url(analysis.Id, "apply"), All(first.Analysis.Version))).ReadAsync<RefactoringResultDto>();

        Assert.False(second.Changed);
        Assert.Equal((0, 0, 0), (second.AppliedCount, second.RejectedCount, second.Passes));
        Assert.Equal(first.Analysis.RefactoredCode, second.Analysis.RefactoredCode);
        Assert.Equal(first.Analysis.Version, second.Analysis.Version); // nothing was written
    }

    [Fact]
    public async Task Refactored_code_analysed_again_has_no_automatic_fix_left()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("CombinedSmellsExample.cs"));
        var applied = await (await session.Client.PostAsync(Url(analysis.Id, "apply"), All(analysis.Version))).ReadAsync<RefactoringResultDto>();

        var again = await IntegrationFixture.AnalyzeAsync(session, applied.Analysis.RefactoredCode!, "Again.cs");

        Assert.Equal("Valid", again.SourceStatus);
        Assert.DoesNotContain(again.Smells, smell => smell.IsAutoFixable);
    }

    [Fact]
    public async Task Selected_fixes_accumulate_and_undo_takes_back_one_apply_at_a_time()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        var first = analysis.Smells[0];
        var second = analysis.Smells[3];

        var one = await (await session.Client.PostAsync(Url(analysis.Id, "apply"), Selected(analysis.Version, first.Id))).ReadAsync<RefactoringResultDto>();
        var two = await (await session.Client.PostAsync(Url(analysis.Id, "apply"), Selected(one.Analysis.Version, second.Id))).ReadAsync<RefactoringResultDto>();

        Assert.Equal(1, one.AppliedCount);
        Assert.Equal([first.Id], FixedIds(one.Analysis));
        Assert.Equal([first.Id, second.Id], FixedIds(two.Analysis));
        Assert.NotEqual(one.Analysis.RefactoredCode, two.Analysis.RefactoredCode);

        var undoOne = await (await session.Client.PostAsync(Url(analysis.Id, "undo"), new UndoRequest(two.Analysis.Version))).ReadAsync<RefactoringResultDto>();
        Assert.Equal([first.Id], FixedIds(undoOne.Analysis));
        Assert.Equal(one.Analysis.RefactoredCode, undoOne.Analysis.RefactoredCode); // recomputed from the original, same text
        Assert.True(undoOne.Analysis.CanUndo);

        var undoTwo = await (await session.Client.PostAsync(Url(analysis.Id, "undo"), new UndoRequest(undoOne.Analysis.Version))).ReadAsync<RefactoringResultDto>();
        Assert.Empty(FixedIds(undoTwo.Analysis));
        Assert.Null(undoTwo.Analysis.RefactoredCode);
        Assert.False(undoTwo.Analysis.CanUndo);
        Assert.All(undoTwo.Analysis.Smells, smell => Assert.Equal("Pending", smell.Suggestions[0].AppliedStatus));

        var undoThree = await session.Client.PostAsync(Url(analysis.Id, "undo"), new UndoRequest(undoTwo.Analysis.Version));
        await undoThree.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.NothingToUndo);
    }

    [Fact]
    public async Task Requests_based_on_an_old_version_or_an_old_preview_are_refused_and_change_nothing()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        var oldPreview = await (await session.Client.PostAsync(Url(analysis.Id, "preview"), All())).ReadAsync<RefactoringPreviewDto>();
        var applied = await (await session.Client.PostAsync(Url(analysis.Id, "apply"), Selected(analysis.Version, analysis.Smells[0].Id)))
            .ReadAsync<RefactoringResultDto>();
        var current = applied.Analysis.Version;

        var noVersion = await session.Client.PostAsync(Url(analysis.Id, "apply"), All());
        var staleApply = await session.Client.PostAsync(Url(analysis.Id, "apply"), All(analysis.Version));
        var stalePreview = await session.Client.PostAsync(Url(analysis.Id, "apply"), All(current, oldPreview.PreviewHash));
        var stalePreviewRequest = await session.Client.PostAsync(Url(analysis.Id, "preview"), All(analysis.Version));
        var staleUndo = await session.Client.PostAsync(Url(analysis.Id, "undo"), new UndoRequest(analysis.Version));
        var undoWithoutVersion = await session.Client.PostAsync(Url(analysis.Id, "undo"), new UndoRequest(null));

        await noVersion.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);
        await staleApply.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.ConcurrencyConflict);
        await stalePreview.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.StalePreview);
        await stalePreviewRequest.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.ConcurrencyConflict);
        await staleUndo.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.ConcurrencyConflict);
        await undoWithoutVersion.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);

        var afterwards = await (await session.Client.GetAsync($"/api/analyses/{analysis.Id}")).ReadAsync<AnalysisDetailDto>();
        Assert.Equal(current, afterwards.Version);
        Assert.Equal(applied.Analysis.RefactoredCode, afterwards.RefactoredCode);
    }

    [Fact]
    public async Task Two_simultaneous_applies_cannot_both_win()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));

        var responses = await Task.WhenAll(
            session.Client.PostAsync(Url(analysis.Id, "apply"), Selected(analysis.Version, analysis.Smells[0].Id)),
            session.Client.PostAsync(Url(analysis.Id, "apply"), Selected(analysis.Version, analysis.Smells[1].Id)));

        Assert.Equal(
            [HttpStatusCode.OK, HttpStatusCode.Conflict],
            responses.Select(response => response.StatusCode).OrderBy(status => (int)status));
        await responses.Single(response => response.StatusCode == HttpStatusCode.Conflict)
            .AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.ConcurrencyConflict);

        // The loser left no trace: exactly one batch, one fixed finding, and code that matches it.
        await using var context = fixture.CreateContext();
        var stored = await context.Analyses.Include(candidate => candidate.CodeSmells).SingleAsync(candidate => candidate.Id == analysis.Id);
        Assert.Equal(1, stored.CurrentBatch);
        Assert.Single(stored.CodeSmells, smell => smell.Status == SmellStatus.Fixed);
        var winner = await responses.Single(response => response.StatusCode == HttpStatusCode.OK).ReadAsync<RefactoringResultDto>();
        Assert.Equal(winner.Analysis.RefactoredCode, stored.RefactoredCode);
    }

    [Fact]
    public async Task Operations_on_a_deleted_analysis_return_not_found()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        await session.Client.DeleteAsync($"/api/analyses/{analysis.Id}?version={analysis.Version}");

        var apply = await session.Client.PostAsync(Url(analysis.Id, "apply"), All(analysis.Version));
        var undo = await session.Client.PostAsync(Url(analysis.Id, "undo"), new UndoRequest(analysis.Version));

        await apply.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.AnalysisNotFound);
        await undo.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.AnalysisNotFound);
    }

    [Fact]
    public async Task Selection_must_name_fixable_findings_of_this_analysis()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        var otherAnalysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("DoubleNegationExample.cs"));
        var manualOnly = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("MagicNumberExample.cs"));

        var empty = await session.Client.PostAsync(Url(analysis.Id, "apply"), Selected(analysis.Version));
        var foreign = await session.Client.PostAsync(Url(analysis.Id, "apply"), Selected(analysis.Version, otherAnalysis.Smells[0].Id));
        var notFixable = await session.Client.PostAsync(Url(manualOnly.Id, "apply"), Selected(manualOnly.Version, manualOnly.Smells[0].Id));
        var unknownMode = await session.Client.PostAsync(Url(analysis.Id, "apply"), new RefactorRequest("everything", null, analysis.Version, null));

        await empty.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.InvalidSelection);
        await foreign.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.InvalidSelection);
        await notFixable.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.InvalidSelection);
        await unknownMode.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);
    }

    [Fact]
    public async Task Code_sent_by_the_client_is_never_used()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        const string Injected = "class Injected { }";
        var json = $$"""{"mode":"all","expectedVersion":{{analysis.Version}},"refactoredCode":"{{Injected}}","previewCode":"{{Injected}}","originalCode":"{{Injected}}"}""";

        var response = await session.Client.PostAsync(Url(analysis.Id, "apply"), new StringContent(json, Encoding.UTF8, "application/json"));
        var result = await response.ReadAsync<RefactoringResultDto>();

        Assert.Equal(analysis.OriginalCode, result.Analysis.OriginalCode);
        Assert.DoesNotContain("Injected", result.Analysis.RefactoredCode, StringComparison.Ordinal);
    }

    private static List<int> FixedIds(AnalysisDetailDto analysis) =>
        analysis.Smells.Where(smell => smell.Status == "Fixed").Select(smell => smell.Id).ToList();
}
