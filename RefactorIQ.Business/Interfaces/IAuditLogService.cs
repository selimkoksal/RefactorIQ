using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;

namespace RefactorIQ.Business.Interfaces;

public interface IAuditLogService
{
    /// <summary>
    /// Records a security-relevant event. Never throws: a logging problem must not break the user's operation.
    /// Messages must not contain passwords, tokens or source code.
    /// </summary>
    Task WriteAsync(
        AuditAction action,
        bool success,
        string? message = null,
        string? entityType = null,
        int? entityId = null,
        int? userId = null,
        string? userName = null);

    Task<PagedResult<AuditLogDto>> GetPageAsync(AuditLogQuery query, CancellationToken cancellationToken);
}
