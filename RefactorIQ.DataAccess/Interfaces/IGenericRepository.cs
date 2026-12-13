using System.Linq.Expressions;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.DataAccess.Interfaces;

/// <summary>
/// The basic operations shared by all repositories, kept small on purpose (Interface Segregation).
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

    /// <summary>
    /// Only for an entity that this DbContext did not load (detached). Entities read through a repository are
    /// tracked: a service changes them and calls <see cref="IUnitOfWork.SaveChangesAsync"/>, nothing else.
    /// </summary>
    void Update(TEntity entity);

    void Remove(TEntity entity);
}
