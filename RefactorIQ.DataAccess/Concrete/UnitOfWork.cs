using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Errors;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess.Concrete;

public class UnitOfWork(RefactorDbContext context) : IUnitOfWork
{
    // Standard SQL state for "unique constraint violated" - read through ADO.NET, not through a PostgreSQL type.
    private const string UniqueViolationSqlState = "23505";

    public async Task<int> SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            // SaveChanges wraps all pending changes in one transaction: everything is written or nothing is.
            return await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            // The row version (xmin) no longer matches: another request changed or deleted the row first.
            throw new ConcurrencyConflictException();
        }
        catch (DbUpdateException exception) when (exception.InnerException is DbException { SqlState: UniqueViolationSqlState })
        {
            // Two requests tried to create the same unique value at the same moment; one of them loses.
            throw new ConcurrencyConflictException();
        }
    }
}
