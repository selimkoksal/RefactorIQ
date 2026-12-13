using Microsoft.EntityFrameworkCore;

namespace RefactorIQ.Data;

/// <summary>
/// Applies the EF Core migrations. Schema changes run with the schema-owner role (refactoriq_migrator);
/// the running application uses a role that cannot change the schema and only asks whether it is up to date.
/// </summary>
public static class DatabaseMigrator
{
    public static async Task<IReadOnlyList<string>> MigrateAsync(string migratorConnectionString, CancellationToken cancellationToken)
    {
        await using var context = CreateContext(migratorConnectionString);
        var pending = (await context.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
        await context.Database.MigrateAsync(cancellationToken);
        return pending;
    }

    public static async Task<IReadOnlyList<string>> GetPendingMigrationsAsync(RefactorDbContext context, CancellationToken cancellationToken) =>
        (await context.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();

    public static RefactorDbContext CreateContext(string connectionString) =>
        new(new DbContextOptionsBuilder<RefactorDbContext>().UseNpgsql(connectionString).Options);
}
