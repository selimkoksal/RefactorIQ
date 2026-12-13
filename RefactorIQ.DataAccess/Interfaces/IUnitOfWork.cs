namespace RefactorIQ.DataAccess.Interfaces;

/// <summary>
/// Commits everything the repositories changed during one business operation as a single transaction.
/// Database-specific failures are translated into the application's own exceptions here,
/// so the Business layer never sees an EF Core or PostgreSQL type.
/// </summary>
public interface IUnitOfWork
{
    /// <exception cref="RefactorIQ.Common.Errors.ConcurrencyConflictException">
    /// The row was changed by another request, or a unique value was taken in the meantime.
    /// </exception>
    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
}
