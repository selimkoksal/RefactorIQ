using System.Linq.Expressions;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.DataAccess.Interfaces;

/// <summary>
/// The operations every entity needs - and nothing more (Interface Segregation).
/// Repositories never save: the caller commits once through <see cref="IUnitOfWork"/>,
/// so one business operation is one database transaction.
/// </summary>
public interface IGenericRepository<TEntity>
    where TEntity : BaseEntity
{
    Task<TEntity?> GetByIdAsync(int id, CancellationToken cancellationToken);

    Task<IReadOnlyList<TEntity>> ListAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    Task<bool> AnyAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    Task<int> CountAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken);

    void Add(TEntity entity);

    void Update(TEntity entity);

    void Remove(TEntity entity);
}
