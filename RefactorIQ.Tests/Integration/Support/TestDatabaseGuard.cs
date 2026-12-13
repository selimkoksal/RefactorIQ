using Npgsql;

namespace RefactorIQ.Tests.Integration.Support;

/// <summary>
/// Integration tests drop and recreate the schema. This guard makes sure that can only ever happen
/// in a database whose name ends with "_test" - first by the configured name, then by asking the server.
/// </summary>
public static class TestDatabaseGuard
{
    private const string RequiredSuffix = "_test";

    public static void EnsureTestDatabaseName(string? databaseName)
    {
        if (databaseName is null || !databaseName.EndsWith(RequiredSuffix, StringComparison.Ordinal))
        {
            throw new InvalidOperationException(
                $"Refusing to run destructive test set-up against database '{databaseName}'. The name must end with '{RequiredSuffix}'.");
        }
    }

    public static async Task EnsureConnectedToTestDatabaseAsync(NpgsqlConnection connection)
    {
        await using var command = new NpgsqlCommand("SELECT current_database()", connection);
        EnsureTestDatabaseName((string?)await command.ExecuteScalarAsync());
    }
}
