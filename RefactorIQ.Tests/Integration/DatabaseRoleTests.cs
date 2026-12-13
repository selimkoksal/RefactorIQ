using Npgsql;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>
/// Least privilege, checked on the real cluster: the role the application runs with cannot change the schema,
/// nobody is a superuser, and the test role and the application role cannot reach each other's database.
/// The only statement sent to the real database is one that must fail, inside a transaction that is rolled back.
/// </summary>
[Trait("Category", "Integration")]
public class DatabaseRoleTests
{
    private static readonly string MainDatabase = new NpgsqlConnectionStringBuilder(TestSettings.MainConnectionString).Database!;
    private static readonly string TestDatabase = new NpgsqlConnectionStringBuilder(TestSettings.TestConnectionString).Database!;

    [Fact]
    public async Task Application_role_cannot_change_the_schema()
    {
        await using var connection = new NpgsqlConnection(TestSettings.MainConnectionString);
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await using var command = new NpgsqlCommand("CREATE TABLE privilege_probe (id int)", connection, transaction);

        var exception = await Assert.ThrowsAsync<PostgresException>(() => command.ExecuteNonQueryAsync());
        await transaction.RollbackAsync();

        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, exception.SqlState);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Runtime_and_test_roles_are_not_superusers(bool mainDatabase)
    {
        await using var connection = new NpgsqlConnection(mainDatabase ? TestSettings.MainConnectionString : TestSettings.TestConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(
            "SELECT rolsuper OR rolcreaterole OR rolcreatedb FROM pg_roles WHERE rolname = current_user", connection);

        Assert.False((bool)(await command.ExecuteScalarAsync())!);
    }

    [Fact]
    public async Task Test_role_cannot_connect_to_the_application_database() =>
        await AssertCannotConnectAsync(TestSettings.TestConnectionString, MainDatabase);

    [Fact]
    public async Task Application_role_cannot_connect_to_the_test_database() =>
        await AssertCannotConnectAsync(TestSettings.MainConnectionString, TestDatabase);

    private static async Task AssertCannotConnectAsync(string connectionString, string otherDatabase)
    {
        var builder = new NpgsqlConnectionStringBuilder(connectionString) { Database = otherDatabase, Pooling = false };
        await using var connection = new NpgsqlConnection(builder.ConnectionString);

        var exception = await Assert.ThrowsAsync<PostgresException>(() => connection.OpenAsync());

        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, exception.SqlState);
    }
}
