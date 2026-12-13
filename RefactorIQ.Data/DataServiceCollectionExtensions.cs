using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace RefactorIQ.Data;

public static class DataServiceCollectionExtensions
{
    /// <summary>
    /// Registers the DbContext (Scoped: one instance per HTTP request = one unit of work) and a factory
    /// for the few places that need a short-lived context of their own (audit logging).
    /// </summary>
    public static IServiceCollection AddRefactorIqData(this IServiceCollection services, string connectionString)
    {
        services.AddDbContextFactory<RefactorDbContext>(options => options.UseNpgsql(connectionString));
        services.AddHealthChecks().AddDbContextCheck<RefactorDbContext>("database");
        return services;
    }
}
