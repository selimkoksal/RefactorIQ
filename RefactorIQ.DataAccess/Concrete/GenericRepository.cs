using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Entities;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess.Concrete;

/// <summary>One implementation for all entities; specific repositories inherit it and add their own queries.</summary>
public class GenericRepository<TEntity>(RefactorDbContext context) : IGenericRepository<TEntity>
    where TEntity : BaseEntity
{
    protected RefactorDbContext Context { get; } = context;

    protected DbSet<TEntity> Set => Context.Set<TEntity>();

    public async Task<TEntity?> GetByIdAsync(int id, CancellationToken cancellationToken) =>
        await Set.FindAsync([id], cancellationToken);

    public async Task<IReadOnlyList<TEntity>> ListAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken) =>
        await Set.Where(predicate).OrderBy(entity => entity.Id).ToListAsync(cancellationToken);

    public Task<bool> AnyAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken) =>
        Set.AnyAsync(predicate, cancellationToken);

    public Task<int> CountAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken) =>
        Set.CountAsync(predicate, cancellationToken);

    public void Add(TEntity entity) => Set.Add(entity);

    public void Update(TEntity entity) => Set.Update(entity);

    public void Remove(TEntity entity) => Set.Remove(entity);
}
