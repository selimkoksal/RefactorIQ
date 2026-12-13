using System.Net;
using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>A user can only ever see or change their own analyses - enforced on the server, for every operation.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class OwnershipTests(IntegrationFixture fixture)
{
    [Fact]
    public async Task Another_users_analysis_looks_like_it_does_not_exist_for_every_operation()
    {
        var owner = await fixture.RegisterAsync("owner");
        var intruder = await fixture.RegisterAsync("intruder");
        var analysis = await IntegrationFixture.AnalyzeAsync(owner, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        var id = analysis.Id;
        var all = new RefactorRequest("all", null, analysis.Version, null);

        HttpResponseMessage[] attempts =
        [
            await intruder.Client.GetAsync($"/api/analyses/{id}"),
            await intruder.Client.GetAsync($"/api/analyses/{id}/smells"),
            await intruder.Client.GetAsync($"/api/analyses/{id}/download?version=original"),
            await intruder.Client.PostAsync($"/api/analyses/{id}/refactor/preview", all),
            await intruder.Client.PostAsync($"/api/analyses/{id}/refactor/apply", all),
            await intruder.Client.PostAsync($"/api/analyses/{id}/refactor/undo", new UndoRequest(analysis.Version)),
            await intruder.Client.DeleteAsync($"/api/analyses/{id}?version={analysis.Version}")
        ];

        foreach (var attempt in attempts)
        {
            // 404, not 403: the intruder cannot even learn that the id exists.
            await attempt.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.AnalysisNotFound);
        }

        var untouched = await (await owner.Client.GetAsync($"/api/analyses/{id}")).ReadAsync<AnalysisDetailDto>();
        Assert.Equal(analysis.Version, untouched.Version);
        Assert.Null(untouched.RefactoredCode);

        await using var context = fixture.CreateContext();
        var audited = await context.AuditLogs
            .Where(log => log.Action == AuditAction.UnauthorizedAccess && log.UserId == intruder.User.Id && log.EntityId == id)
            .ToListAsync();
        Assert.Equal(attempts.Length, audited.Count);
        Assert.All(audited, log => Assert.False(log.Success));
    }

    [Fact]
    public async Task An_id_that_exists_for_nobody_is_not_reported_as_an_intrusion()
    {
        var session = await fixture.RegisterAsync();

        var response = await session.Client.GetAsync($"/api/analyses/{int.MaxValue}");

        await response.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.AnalysisNotFound);
        await using var context = fixture.CreateContext();
        Assert.False(await context.AuditLogs.AnyAsync(log => log.Action == AuditAction.UnauthorizedAccess && log.UserId == session.User.Id));
    }

    [Fact]
    public async Task Lists_and_statistics_never_include_other_users_data()
    {
        var owner = await fixture.RegisterAsync("owner");
        var other = await fixture.RegisterAsync("other");
        await IntegrationFixture.AnalyzeAsync(owner, IntegrationFixture.Sample("BasicBooleanSmells.cs"));

        var history = await (await other.Client.GetAsync("/api/analyses")).ReadAsync<PagedResult<AnalysisSummaryDto>>();
        var dashboard = await (await other.Client.GetAsync("/api/dashboard")).ReadAsync<DashboardDto>();

        Assert.Empty(history.Items);
        Assert.Equal((0, 0), (dashboard.TotalAnalyses, dashboard.TotalSmells));
        Assert.Empty(dashboard.RecentAnalyses);
    }

    [Fact]
    public async Task Even_an_administrator_cannot_open_another_users_analysis()
    {
        var owner = await fixture.RegisterAsync("owner");
        var admin = await fixture.LoginAdminAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(owner, "class A { }");

        var response = await admin.Client.GetAsync($"/api/analyses/{analysis.Id}");

        await response.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.AnalysisNotFound); // admins read logs, not other people's code
    }
}
