using Microsoft.Extensions.Logging;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

public class AuditLogService(IAuditLogRepository repository, ICurrentUser currentUser, ILogger<AuditLogService> logger)
    : IAuditLogService
{
    private const int MaxMessageLength = 500;

    public async Task WriteAsync(
        AuditAction action,
        bool success,
        string? message = null,
        string? entityType = null,
        int? entityId = null,
        int? userId = null,
        string? userName = null)
    {
        var entry = new AuditLog
        {
            CreatedAtUtc = DateTime.UtcNow,
            Action = action,
            Success = success,
            Message = Truncate(message),
            EntityType = entityType,
            EntityId = entityId,
            UserId = userId ?? currentUser.UserId,
            UserName = Truncate(userName ?? currentUser.UserName, 254),
            IpAddress = currentUser.IpAddress,
            TraceId = currentUser.TraceId
        };

        // The same event also goes to the application log (console / log file). Only identifiers are
        // written there - never the message text, source code, passwords or tokens.
        logger.Log(
            success ? LogLevel.Information : LogLevel.Warning,
            "Audit {Action} success={Success} user={UserName} entity={EntityType}/{EntityId} trace={TraceId}",
            action, success, entry.UserName, entityType, entityId, entry.TraceId);

        try
        {
            // Not tied to the request's cancellation: the event happened and must be recorded.
            await repository.AppendAsync(entry, CancellationToken.None);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Audit entry {Action} could not be written.", action);
        }
    }

    public async Task<PagedResult<AuditLogDto>> GetPageAsync(AuditLogQuery query, CancellationToken cancellationToken)
    {
        var page = await repository.GetPageAsync(query, cancellationToken);
        var items = page.Items
            .Select(log => new AuditLogDto(
                log.Id, log.CreatedAtUtc, log.UserName, log.Action.ToString(), log.EntityType, log.EntityId,
                log.Success, log.Message, log.IpAddress))
            .ToList();

        return new PagedResult<AuditLogDto>(items, page.Page, page.PageSize, page.TotalCount);
    }

    private static string? Truncate(string? text, int maxLength = MaxMessageLength) =>
        text is null || text.Length <= maxLength ? text : text[..maxLength];
}
