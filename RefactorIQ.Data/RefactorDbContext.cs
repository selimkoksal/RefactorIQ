using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.Data;

/// <summary>
/// EF Core gateway to the PostgreSQL database. It only describes the model;
/// queries live in the repositories of RefactorIQ.DataAccess.
/// </summary>
public class RefactorDbContext(DbContextOptions<RefactorDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();

    public DbSet<Analysis> Analyses => Set<Analysis>();

    public DbSet<CodeSmell> CodeSmells => Set<CodeSmell>();

    public DbSet<RefactoringSuggestion> RefactoringSuggestions => Set<RefactoringSuggestion>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Each entity has its own IEntityTypeConfiguration class in /Configurations (Fluent API).
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(RefactorDbContext).Assembly);
    }
}
