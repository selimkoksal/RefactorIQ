using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Business.Services;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.Business;

public static class BusinessServiceCollectionExtensions
{
    public static IServiceCollection AddBusiness(this IServiceCollection services)
    {
        // Singleton: stateless lookups and the shared analysis slots.
        services.AddSingleton<ILanguageRegistry, LanguageRegistry>();
        services.AddSingleton<IAnalysisRunner, AnalysisRunner>();
        services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();

        // Scoped: use-case services work with the request's repositories and current user.
        services.AddScoped<IOwnedAnalysisReader, OwnedAnalysisReader>();
        services.AddScoped<IAuditLogService, AuditLogService>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<ICodeAnalysisService, CodeAnalysisService>();
        services.AddScoped<IAnalysisHistoryService, AnalysisHistoryService>();
        services.AddScoped<IRefactoringService, RefactoringService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IRuleCatalogService, RuleCatalogService>();
        services.AddScoped<IDemoAccountSeeder, DemoAccountSeeder>();
        return services;
    }
}
