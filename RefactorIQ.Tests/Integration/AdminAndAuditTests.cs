using System.Net;
using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>Role-based access to the audit trail, and what the audit trail does and does not contain.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class AdminAndAuditTests(IntegrationFixture fixture)
{
    private const string SecretLine = "int verySecretBusinessRule = 424242;";

    [Fact]
    public async Task Audit_log_is_for_administrators_only()
    {
        var user = await fixture.RegisterAsync();
        var admin = await fixture.LoginAdminAsync();

        var asUser = await user.Client.GetAsync("/api/admin/logs");
        var asAdmin = await admin.Client.GetAsync("/api/admin/logs");

        await asUser.AssertProblemAsync(HttpStatusCode.Forbidden, ErrorCodes.Forbidden);
        Assert.Equal("Admin", admin.User.Role);
        Assert.NotEmpty((await asAdmin.ReadAsync<PagedResult<AuditLogDto>>()).Items);
    }

    [Fact]
    public async Task Seeded_demo_accounts_are_marked_and_their_passwords_are_hashed()
    {
        await using var context = fixture.CreateContext();

        var seeded = await context.Users.Where(user => user.IsDemoAccount).OrderBy(user => user.UserName).ToListAsync();

        Assert.Equal(["admin", "demo"], seeded.Select(user => user.UserName));
        Assert.Equal([UserRole.Admin, UserRole.User], seeded.Select(user => user.Role));
        Assert.All(seeded, user => Assert.DoesNotContain(fixture.AdminPassword, user.PasswordHash, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Every_step_of_the_main_flow_leaves_an_audit_entry()
    {
        var session = await fixture.RegisterAsync("audit");
        await fixture.Factory.CreateClient().PostAsync("/api/auth/login", new LoginRequest(session.User.UserName, session.Password));
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        var applied = await (await session.Client.PostAsync(
            $"/api/analyses/{analysis.Id}/refactor/apply", new RefactorRequest("all", null, analysis.Version, null))).ReadAsync<RefactoringResultDto>();
        var undone = await (await session.Client.PostAsync(
            $"/api/analyses/{analysis.Id}/refactor/undo", new UndoRequest(applied.Analysis.Version))).ReadAsync<RefactoringResultDto>();
        await session.Client.DeleteAsync($"/api/analyses/{analysis.Id}?version={undone.Analysis.Version}");

        var admin = await fixture.LoginAdminAsync();
        var page = await (await admin.Client.GetAsync($"/api/admin/logs?userName={session.User.UserName}&pageSize=50"))
            .ReadAsync<PagedResult<AuditLogDto>>();
        var onlyApplied = await (await admin.Client.GetAsync($"/api/admin/logs?userName={session.User.UserName}&action=RefactoringApplied"))
            .ReadAsync<PagedResult<AuditLogDto>>();

        Assert.Equal(
            [
                "AnalysisDeleted", "RefactoringUndone", "RefactoringApplied", "RefactoringRequested",
                "AnalysisCompleted", "AnalysisStarted", "LoginSucceeded", "UserRegistered"
            ],
            page.Items.Select(entry => entry.Action)); // newest first
        Assert.All(page.Items, entry => Assert.True(entry.Success));
        Assert.Equal(analysis.Id, Assert.Single(onlyApplied.Items).EntityId);
    }

    [Fact]
    public async Task Audit_trail_contains_no_password_token_or_source_code()
    {
        var session = await fixture.RegisterAsync("secret");
        var source = "public class A\n{\n    public bool F(bool x)\n    {\n        " + SecretLine + "\n        return x == true;\n    }\n}\n";
        var analysis = await IntegrationFixture.AnalyzeAsync(session, source);
        await session.Client.PostAsync($"/api/analyses/{analysis.Id}/refactor/apply", new RefactorRequest("all", null, analysis.Version, null));
        await fixture.Factory.CreateClient().PostAsync("/api/auth/login", new LoginRequest(session.User.UserName, session.Password + "x"));

        await using var context = fixture.CreateContext();
        var entries = await context.AuditLogs.Where(log => log.UserId == session.User.Id).ToListAsync();
        var everything = string.Join('\n', entries.Select(log => $"{log.Message}|{log.EntityType}|{log.UserName}|{log.TraceId}"));

        Assert.True(entries.Count >= 4);
        Assert.DoesNotContain(session.Password, everything, StringComparison.Ordinal);
        Assert.DoesNotContain(session.Token, everything, StringComparison.Ordinal);
        Assert.DoesNotContain("verySecretBusinessRule", everything, StringComparison.Ordinal);
    }
}
