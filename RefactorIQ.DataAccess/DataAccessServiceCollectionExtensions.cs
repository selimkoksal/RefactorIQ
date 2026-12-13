using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.DataAccess.Concrete;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess;

public static class DataAccessServiceCollectionExtensions
{
    /// <summary>
    /// Repositories and the unit of work are Scoped: they share the request's DbContext,
    /// so everything a request changes is committed together.
    /// </summary>
    public static IServiceCollection AddDataAccess(this IServiceCollection services)
    {
        // Open generic registration: IGenericRepository<Anything> resolves to GenericRepository<Anything>, so an
        // entity without special queries needs no repository class of its own. The services use the specific
        // repositories below, which inherit the generic one.
        services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IAnalysisRepository, AnalysisRepository>();
        services.AddScoped<ICodeSmellRepository, CodeSmellRepository>();
        services.AddScoped<IRefactoringSuggestionRepository, RefactoringSuggestionRepository>();
        services.AddScoped<IAuditLogRepository, AuditLogRepository>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        return services;
    }
}
