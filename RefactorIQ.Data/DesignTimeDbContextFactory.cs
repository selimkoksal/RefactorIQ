using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace RefactorIQ.Data;

/// <summary>
/// Used only by the "dotnet ef" command line tool (e.g. "migrations add").
/// Creating a migration compares the model with the last snapshot and needs no database connection,
/// so no password is required here; a real connection string can be supplied through the environment.
/// </summary>
public class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<RefactorDbContext>
{
    private const string ConnectionVariable = "REFACTORIQ_MIGRATOR_CONNECTION";

    public RefactorDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable(ConnectionVariable)
            ?? "Host=localhost;Port=5433;Database=refactoriq;Username=refactoriq_migrator";

        return DatabaseMigrator.CreateContext(connectionString);
    }
}
