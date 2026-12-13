using RefactorIQ.Business.Interfaces;
using RefactorIQ.Data;

namespace RefactorIQ.WebApi.Infrastructure;

/// <summary>Work done once when the process starts, outside the HTTP pipeline.</summary>
public static class StartupTasks
{
    /// <summary>
    /// "--migrate": applies the EF Core migrations with the schema-owner role and exits.
    /// The running application uses a role that cannot change the schema.
    /// </summary>
    public static async Task<int> MigrateAsync(IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Migrator");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            Console.Error.WriteLine("ConnectionStrings:Migrator is not configured. Run Scripts\\Setup.ps1 first.");
            return 1;
        }

        var applied = await DatabaseMigrator.MigrateAsync(connectionString, CancellationToken.None);
        Console.WriteLine(applied.Count == 0
            ? "Database schema is up to date."
            : $"Applied {applied.Count} migration(s): {string.Join(", ", applied)}");
        return 0;
    }

    /// <summary>Refuses to start on an outdated schema and creates the demo accounts when passwords are configured.</summary>
    public static async Task<bool> PrepareDatabaseAsync(WebApplication app)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger(nameof(StartupTasks));

        var pending = await DatabaseMigrator.GetPendingMigrationsAsync(
            scope.ServiceProvider.GetRequiredService<RefactorDbContext>(), CancellationToken.None);
        if (pending.Count > 0)
        {
            logger.LogCritical(
                "The database schema is missing {Count} migration(s). Run Scripts\\Start.ps1 or 'dotnet run --project RefactorIQ.WebApi -- --migrate'.",
                pending.Count);
            return false;
        }

        var adminPassword = app.Configuration["Seed:AdminPassword"];
        var demoPassword = app.Configuration["Seed:DemoPassword"];
        if (!string.IsNullOrWhiteSpace(adminPassword) && !string.IsNullOrWhiteSpace(demoPassword))
        {
            // No built-in default passwords: demo accounts exist only when the operator configured them.
            await scope.ServiceProvider.GetRequiredService<IDemoAccountSeeder>()
                .SeedAsync(adminPassword, demoPassword, CancellationToken.None);
        }

        return true;
    }
}
