using Microsoft.EntityFrameworkCore;
using Npgsql;
using RefactorIQ.Common.Entities;
using RefactorIQ.Data;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>The schema the migrations create on a real PostgreSQL server, and the rules it enforces by itself.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class DatabaseSchemaTests(IntegrationFixture fixture)
{
    [Theory]
    [InlineData("refactoriq")]
    [InlineData("postgres")]
    [InlineData("refactoriq_test_copy")]
    [InlineData("")]
    [InlineData(null)]
    public void Guard_refuses_every_database_that_is_not_a_test_database(string? databaseName) =>
        Assert.Throws<InvalidOperationException>(() => TestDatabaseGuard.EnsureTestDatabaseName(databaseName));

    [Fact]
    public async Task Tests_run_in_the_test_database_with_the_test_role()
    {
        await using var connection = await fixture.OpenConnectionAsync();
        await using var command = new NpgsqlCommand("SELECT current_database() || '|' || current_user", connection);

        var parts = ((string)(await command.ExecuteScalarAsync())!).Split('|');

        Assert.EndsWith("_test", parts[0], StringComparison.Ordinal);
        Assert.Equal("refactoriq_test", parts[1]);
    }

    [Fact]
    public async Task Migrations_build_the_whole_schema_from_an_empty_database()
    {
        Assert.Contains(fixture.AppliedMigrations, migration => migration.EndsWith("_InitialCreate", StringComparison.Ordinal));

        await using var connection = await fixture.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name", connection);
        var tables = new List<string>();
        await using (var reader = await command.ExecuteReaderAsync())
        {
            while (await reader.ReadAsync())
            {
                tables.Add(reader.GetString(0));
            }
        }

        Assert.Equal(
            ["Analyses", "AuditLogs", "CodeSmells", "RefactoringSuggestions", "Users", "__EFMigrationsHistory"],
            tables.OrderBy(name => name, StringComparer.Ordinal));
    }

    [Fact]
    public async Task Migrations_and_entity_model_are_in_sync()
    {
        await using var context = fixture.CreateContext();

        Assert.Empty(await DatabaseMigrator.GetPendingMigrationsAsync(context, CancellationToken.None));
        Assert.False(context.Database.HasPendingModelChanges()); // a changed entity without a migration would show up here
    }

    [Fact]
    public async Task Two_users_cannot_share_a_normalized_user_name()
    {
        await using var context = fixture.CreateContext();
        var first = TestData.NewUser();
        var second = TestData.NewUser();
        second.NormalizedUserName = first.NormalizedUserName;
        context.Users.AddRange(first, second);

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());

        Assert.Equal(PostgresErrorCodes.UniqueViolation, ((PostgresException)exception.InnerException!).SqlState);
    }

    [Fact]
    public async Task Two_users_cannot_share_a_normalized_email()
    {
        await using var context = fixture.CreateContext();
        var first = TestData.NewUser();
        var second = TestData.NewUser();
        second.NormalizedEmail = first.NormalizedEmail;
        context.Users.AddRange(first, second);

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());

        Assert.Equal(PostgresErrorCodes.UniqueViolation, ((PostgresException)exception.InnerException!).SqlState);
    }

    [Fact]
    public async Task Role_column_accepts_only_known_roles_and_stores_them_as_text()
    {
        var user = await SaveUserAsync();
        await using var connection = await fixture.OpenConnectionAsync();

        await using var read = new NpgsqlCommand("SELECT \"Role\" FROM \"Users\" WHERE \"Id\" = @id", connection);
        read.Parameters.AddWithValue("id", user.Id);
        Assert.Equal("User", await read.ExecuteScalarAsync()); // enum stored by name, readable in pgAdmin

        await using var write = new NpgsqlCommand("UPDATE \"Users\" SET \"Role\" = 'Root' WHERE \"Id\" = @id", connection);
        write.Parameters.AddWithValue("id", user.Id);
        var exception = await Assert.ThrowsAsync<PostgresException>(() => write.ExecuteNonQueryAsync());
        Assert.Equal(PostgresErrorCodes.CheckViolation, exception.SqlState);
    }

    [Fact]
    public async Task Deleting_an_analysis_removes_its_findings_and_suggestions()
    {
        await using var context = fixture.CreateContext();
        var analysis = TestData.NewAnalysis(TestData.NewUser(), smellCount: 3);
        context.Analyses.Add(analysis);
        await context.SaveChangesAsync();
        var smellIds = analysis.CodeSmells.Select(smell => smell.Id).ToList();

        await DeleteAsync("Analyses", analysis.Id);

        await using var verify = fixture.CreateContext();
        Assert.False(await verify.CodeSmells.AnyAsync(smell => smellIds.Contains(smell.Id)));
        Assert.False(await verify.RefactoringSuggestions.AnyAsync(suggestion => smellIds.Contains(suggestion.CodeSmellId)));
    }

    [Fact]
    public async Task A_user_who_owns_analyses_cannot_be_deleted()
    {
        await using var context = fixture.CreateContext();
        var analysis = TestData.NewAnalysis(TestData.NewUser());
        context.Analyses.Add(analysis);
        await context.SaveChangesAsync();

        var exception = await Assert.ThrowsAsync<PostgresException>(() => DeleteAsync("Users", analysis.UserId));

        Assert.Equal(PostgresErrorCodes.RestrictViolation, exception.SqlState); // ON DELETE RESTRICT
    }

    [Fact]
    public async Task Audit_entries_survive_the_deletion_of_their_user()
    {
        var user = await SaveUserAsync();
        await using (var context = fixture.CreateContext())
        {
            context.AuditLogs.Add(new AuditLog { UserId = user.Id, UserName = user.UserName, Success = true, CreatedAtUtc = DateTime.UtcNow });
            await context.SaveChangesAsync();
        }

        await DeleteAsync("Users", user.Id);

        await using var verify = fixture.CreateContext();
        var entry = await verify.AuditLogs.SingleAsync(log => log.UserName == user.UserName);
        Assert.Null(entry.UserId); // the link is cleared, the record of what happened stays
    }

    [Fact]
    public async Task Timestamps_round_trip_as_utc()
    {
        var created = new DateTime(2026, 3, 29, 1, 30, 0, DateTimeKind.Utc); // inside a daylight-saving gap in many zones
        var user = TestData.NewUser();
        user.CreatedAtUtc = created;
        await using (var context = fixture.CreateContext())
        {
            context.Users.Add(user);
            await context.SaveChangesAsync();
        }

        await using var verify = fixture.CreateContext();
        var stored = await verify.Users.SingleAsync(candidate => candidate.Id == user.Id);

        Assert.Equal(DateTimeKind.Utc, stored.CreatedAtUtc.Kind);
        Assert.Equal(created, stored.CreatedAtUtc);
    }

    [Fact]
    public async Task A_local_time_cannot_be_stored_by_accident()
    {
        await using var context = fixture.CreateContext();
        var user = TestData.NewUser();
        user.CreatedAtUtc = DateTime.Now; // Kind = Local

        await Assert.ThrowsAnyAsync<Exception>(() => context.SaveChangesAsync(AddAndReturn(context, user)));
    }

    private static CancellationToken AddAndReturn(RefactorDbContext context, User user)
    {
        context.Users.Add(user);
        return CancellationToken.None;
    }

    private async Task<User> SaveUserAsync()
    {
        await using var context = fixture.CreateContext();
        var user = TestData.NewUser();
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private async Task DeleteAsync(string table, int id)
    {
        await using var connection = await fixture.OpenConnectionAsync();
        await using var command = new NpgsqlCommand($"DELETE FROM \"{table}\" WHERE \"Id\" = @id", connection);
        command.Parameters.AddWithValue("id", id);
        await command.ExecuteNonQueryAsync();
    }
}
