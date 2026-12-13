using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Concrete;
using RefactorIQ.DataAccess.Interfaces;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>Repositories and the unit of work against real PostgreSQL (no in-memory provider).</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class RepositoryTests(IntegrationFixture fixture)
{
    [Fact]
    public async Task Repository_changes_reach_the_database_only_through_the_unit_of_work()
    {
        await using var context = fixture.CreateContext();
        var users = new GenericRepository<User>(context);
        var user = TestData.NewUser();

        users.Add(user);
        Assert.False(await ExistsAsync(user.NormalizedUserName)); // nothing saved yet

        await new UnitOfWork(context).SaveChangesAsync(CancellationToken.None);
        Assert.True(await ExistsAsync(user.NormalizedUserName));
    }

    [Fact]
    public async Task Generic_repository_reads_updates_and_removes_entities()
    {
        await using var context = fixture.CreateContext();
        var users = new GenericRepository<User>(context);
        var unitOfWork = new UnitOfWork(context);
        var user = TestData.NewUser("generic");
        users.Add(user);
        await unitOfWork.SaveChangesAsync(CancellationToken.None);

        Assert.Equal(user.UserName, (await users.GetByIdAsync(user.Id, CancellationToken.None))!.UserName);
        Assert.Null(await users.GetByIdAsync(int.MaxValue, CancellationToken.None));
        Assert.True(await users.AnyAsync(candidate => candidate.Id == user.Id, CancellationToken.None));
        Assert.Equal(1, await users.CountAsync(candidate => candidate.NormalizedUserName == user.NormalizedUserName, CancellationToken.None));
        Assert.Single(await users.ListAsync(candidate => candidate.Id == user.Id, CancellationToken.None));

        user.IsActive = false;
        users.Update(user);
        await unitOfWork.SaveChangesAsync(CancellationToken.None);
        await using (var verify = fixture.CreateContext())
        {
            Assert.False((await verify.Users.SingleAsync(candidate => candidate.Id == user.Id)).IsActive);
        }

        users.Remove(user);
        await unitOfWork.SaveChangesAsync(CancellationToken.None);
        Assert.False(await ExistsAsync(user.NormalizedUserName));
    }

    [Fact]
    public async Task One_save_is_one_transaction_a_failing_row_rolls_everything_back()
    {
        await using var context = fixture.CreateContext();
        var fileName = $"Atomic_{Guid.NewGuid():N}.cs";
        var analysis = TestData.NewAnalysis(TestData.NewUser(), fileName, smellCount: 1);
        analysis.CodeSmells.Add(TestData.NewSmell("RF001", spanStart: 0)); // same rule + position: violates the unique index
        new GenericRepository<Analysis>(context).Add(analysis);

        await Assert.ThrowsAsync<ConcurrencyConflictException>(() => new UnitOfWork(context).SaveChangesAsync(CancellationToken.None));

        await using var verify = fixture.CreateContext();
        Assert.False(await verify.Analyses.AnyAsync(candidate => candidate.FileName == fileName)); // neither the analysis...
        Assert.False(await ExistsAsync(analysis.User.NormalizedUserName)); // ...nor its user
    }

    [Fact]
    public async Task A_write_based_on_stale_data_is_rejected()
    {
        var id = await SaveAnalysisAsync();
        await using var first = fixture.CreateContext();
        await using var second = fixture.CreateContext();
        var firstCopy = await first.Analyses.SingleAsync(analysis => analysis.Id == id);
        var secondCopy = await second.Analyses.SingleAsync(analysis => analysis.Id == id);

        firstCopy.RefactoredCode = "first";
        await new UnitOfWork(first).SaveChangesAsync(CancellationToken.None);

        secondCopy.RefactoredCode = "second";
        await Assert.ThrowsAsync<ConcurrencyConflictException>(() => new UnitOfWork(second).SaveChangesAsync(CancellationToken.None));

        await using var verify = fixture.CreateContext();
        var stored = await verify.Analyses.SingleAsync(analysis => analysis.Id == id);
        Assert.Equal("first", stored.RefactoredCode);
        Assert.NotEqual(secondCopy.Version, stored.Version); // the row version moved with the first write
    }

    [Fact]
    public async Task Analysis_with_details_is_returned_only_to_its_owner_with_ordered_findings()
    {
        await using var context = fixture.CreateContext();
        var owner = TestData.NewUser();
        var stranger = TestData.NewUser();
        var analysis = TestData.NewAnalysis(owner, smellCount: 0);
        analysis.CodeSmells.Add(TestData.NewSmell("RF003", spanStart: 50));
        analysis.CodeSmells.Add(TestData.NewSmell("RF002", spanStart: 5));
        analysis.CodeSmells.Add(TestData.NewSmell("RF001", spanStart: 5));
        context.AddRange(analysis, stranger);
        await context.SaveChangesAsync();

        await using var readContext = fixture.CreateContext();
        var repository = new AnalysisRepository(readContext);

        var found = await repository.GetOwnedWithDetailsAsync(analysis.Id, owner.Id, CancellationToken.None);
        Assert.NotNull(found);
        Assert.Equal(3, found.CodeSmells.Count);
        Assert.Equal(["RF001", "RF002", "RF003"], found.CodeSmells.Select(smell => smell.RuleId)); // position, then rule id
        Assert.All(found.CodeSmells, smell => Assert.Single(smell.Suggestions));
        Assert.Null(await repository.GetOwnedWithDetailsAsync(analysis.Id, stranger.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Summaries_are_paged_newest_first_and_counted_per_analysis()
    {
        await using var context = fixture.CreateContext();
        var user = TestData.NewUser();
        for (var index = 0; index < 5; index++)
        {
            var analysis = TestData.NewAnalysis(user, $"File{index}.cs", smellCount: index);
            analysis.CreatedAtUtc = new DateTime(2026, 1, 1 + index, 0, 0, 0, DateTimeKind.Utc);
            context.Analyses.Add(analysis);
        }

        context.Analyses.Add(TestData.NewAnalysis(TestData.NewUser(), "SomeoneElse.cs"));
        await context.SaveChangesAsync();

        var repository = new AnalysisRepository(fixture.CreateContext());
        var firstPage = await repository.GetSummariesAsync(user.Id, new AnalysisQuery(Page: 1, PageSize: 2), CancellationToken.None);
        var lastPage = await repository.GetSummariesAsync(user.Id, new AnalysisQuery(Page: 3, PageSize: 2), CancellationToken.None);

        Assert.Equal(5, firstPage.TotalCount); // the other user's analysis is not counted
        Assert.Equal(["File4.cs", "File3.cs"], firstPage.Items.Select(item => item.FileName));
        Assert.Equal(["File0.cs"], lastPage.Items.Select(item => item.FileName));
        Assert.Equal(4, firstPage.Items[0].SmellCount);
        Assert.Equal(4, firstPage.Items[0].AutoFixableCount);
        Assert.Equal(0, firstPage.Items[0].AppliedCount);
    }

    [Fact]
    public async Task Search_ignores_case_and_treats_wildcard_characters_literally()
    {
        await using var context = fixture.CreateContext();
        var user = TestData.NewUser();
        context.Analyses.AddRange(
            TestData.NewAnalysis(user, "Order_Service.cs"),
            TestData.NewAnalysis(user, "OrderXService.cs"),
            TestData.NewAnalysis(user, "Report100%.cs"),
            TestData.NewAnalysis(user, "Report1000.cs"));
        await context.SaveChangesAsync();
        var repository = new AnalysisRepository(fixture.CreateContext());

        async Task<List<string>> SearchAsync(string text) =>
            (await repository.GetSummariesAsync(user.Id, new AnalysisQuery(Search: text), CancellationToken.None))
            .Items.Select(item => item.FileName).OrderBy(name => name, StringComparer.Ordinal).ToList();

        Assert.Equal(["OrderXService.cs", "Order_Service.cs"], await SearchAsync("ORDER"));
        Assert.Equal(["Order_Service.cs"], await SearchAsync("order_")); // "_" is not "any character"
        Assert.Equal(["Report100%.cs"], await SearchAsync("100%"));      // "%" is not "anything"
        Assert.Empty(await SearchAsync("' OR 1=1 --"));                 // a parameter, never part of the SQL text
    }

    [Fact]
    public async Task Findings_can_be_filtered_by_severity_rule_and_fix_type()
    {
        await using var context = fixture.CreateContext();
        var analysis = TestData.NewAnalysis(TestData.NewUser(), smellCount: 0);
        analysis.CodeSmells.Add(TestData.NewSmell("RF001", 0, Severity.Low, autoFixable: true));
        analysis.CodeSmells.Add(TestData.NewSmell("RF004", 10, Severity.Medium, autoFixable: false));
        analysis.CodeSmells.Add(TestData.NewSmell("RF007", 20, Severity.High, autoFixable: false));
        context.Analyses.Add(analysis);
        await context.SaveChangesAsync();
        var repository = new CodeSmellRepository(fixture.CreateContext());

        async Task<List<string>> ListAsync(SmellFilter filter) =>
            (await repository.ListByAnalysisAsync(analysis.Id, filter, CancellationToken.None)).Select(smell => smell.RuleId).ToList();

        Assert.Equal(["RF001", "RF004", "RF007"], await ListAsync(new SmellFilter()));
        Assert.Equal(["RF007"], await ListAsync(new SmellFilter(Severity: "high")));
        Assert.Equal(["RF004"], await ListAsync(new SmellFilter(RuleId: "RF004")));
        Assert.Equal(["RF004", "RF007"], await ListAsync(new SmellFilter(AutoFixable: false)));
        Assert.Empty(await ListAsync(new SmellFilter(Severity: "Low", AutoFixable: false)));
    }

    [Fact]
    public async Task Dashboard_counts_are_grouped_in_the_database_per_user()
    {
        await using var context = fixture.CreateContext();
        var user = TestData.NewUser();
        var analysis = TestData.NewAnalysis(user, smellCount: 0);
        analysis.CodeSmells.Add(TestData.NewSmell("RF001", 0, Severity.Low));
        analysis.CodeSmells.Add(TestData.NewSmell("RF001", 10, Severity.Low));
        analysis.CodeSmells.Add(TestData.NewSmell("RF007", 20, Severity.High, autoFixable: false));
        analysis.CodeSmells.First().Suggestions.First().AppliedStatus = RefactoringStatus.Applied;
        context.Analyses.AddRange(analysis, TestData.NewAnalysis(TestData.NewUser(), smellCount: 4));
        await context.SaveChangesAsync();

        var smells = new CodeSmellRepository(fixture.CreateContext());
        var suggestions = new RefactoringSuggestionRepository(fixture.CreateContext());

        Assert.Equal(
            [new CountByKeyDto("RF001", 2), new CountByKeyDto("RF007", 1)],
            await smells.CountByRuleAsync(user.Id, CancellationToken.None));
        Assert.Equal(
            [new CountByKeyDto("High", 1), new CountByKeyDto("Low", 2)],
            await smells.CountBySeverityAsync(user.Id, CancellationToken.None));
        Assert.Equal(1, await suggestions.CountAppliedAsync(user.Id, CancellationToken.None));
    }

    [Fact]
    public async Task User_is_found_by_normalized_user_name_or_email()
    {
        await using var context = fixture.CreateContext();
        var user = TestData.NewUser("login");
        context.Users.Add(user);
        await context.SaveChangesAsync();
        var repository = new UserRepository(fixture.CreateContext());

        Assert.Equal(user.Id, (await repository.FindByLoginAsync(user.NormalizedUserName, CancellationToken.None))!.Id);
        Assert.Equal(user.Id, (await repository.FindByLoginAsync(user.NormalizedEmail, CancellationToken.None))!.Id);
        Assert.Null(await repository.FindByLoginAsync("NOBODY_" + Guid.NewGuid().ToString("N"), CancellationToken.None));
    }

    [Fact]
    public async Task Audit_log_is_append_only_filtered_and_newest_first()
    {
        var marker = "audit_" + Guid.NewGuid().ToString("N")[..8];
        await using var scope = fixture.Factory.Services.CreateAsyncScope();
        var repository = scope.ServiceProvider.GetRequiredService<IAuditLogRepository>();
        for (var index = 0; index < 3; index++)
        {
            await repository.AppendAsync(
                new AuditLog
                {
                    UserName = marker,
                    Action = index == 2 ? AuditAction.LoginFailed : AuditAction.LoginSucceeded,
                    Success = index != 2,
                    Message = $"entry {index}",
                    CreatedAtUtc = new DateTime(2026, 5, 1, 12, index, 0, DateTimeKind.Utc)
                },
                CancellationToken.None);
        }

        var all = await repository.GetPageAsync(new AuditLogQuery(UserName: marker.ToUpperInvariant()), CancellationToken.None);
        var failures = await repository.GetPageAsync(new AuditLogQuery(Action: "LoginFailed", UserName: marker), CancellationToken.None);
        var secondPage = await repository.GetPageAsync(new AuditLogQuery(Page: 2, PageSize: 2, UserName: marker), CancellationToken.None);

        Assert.Equal(["entry 2", "entry 1", "entry 0"], all.Items.Select(log => log.Message));
        Assert.Equal(["entry 2"], failures.Items.Select(log => log.Message));
        Assert.Equal(["entry 0"], secondPage.Items.Select(log => log.Message));
        Assert.Equal(3, secondPage.TotalCount);
        Assert.DoesNotContain(typeof(IAuditLogRepository).GetMethods(), method => method.Name.StartsWith("Update", StringComparison.Ordinal) || method.Name.StartsWith("Remove", StringComparison.Ordinal) || method.Name.StartsWith("Delete", StringComparison.Ordinal));
    }

    private async Task<bool> ExistsAsync(string normalizedUserName)
    {
        await using var context = fixture.CreateContext();
        return await context.Users.AnyAsync(user => user.NormalizedUserName == normalizedUserName);
    }

    private async Task<int> SaveAnalysisAsync()
    {
        await using var context = fixture.CreateContext();
        var analysis = TestData.NewAnalysis(TestData.NewUser());
        context.Analyses.Add(analysis);
        await context.SaveChangesAsync();
        return analysis.Id;
    }
}
