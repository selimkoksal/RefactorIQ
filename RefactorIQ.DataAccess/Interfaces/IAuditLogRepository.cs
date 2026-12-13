using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.DataAccess.Interfaces;

/// <summary>
/// Append-only by design: an audit trail must not offer update or delete,
/// so this repository deliberately does not extend the generic one (Interface Segregation).
/// </summary>
public interface IAuditLogRepository
{
    /// <summary>
    /// Writes the entry immediately in its own short transaction, so it is kept even when
    /// the business operation it describes fails and is rolled back.
    /// </summary>
    Task AppendAsync(AuditLog entry, CancellationToken cancellationToken);

    Task<PagedResult<AuditLog>> GetPageAsync(AuditLogQuery query, CancellationToken cancellationToken);
}
