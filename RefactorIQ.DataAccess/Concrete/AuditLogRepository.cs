using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess.Concrete;

public class AuditLogRepository(IDbContextFactory<RefactorDbContext> contextFactory) : IAuditLogRepository
{
    private const int MaxPageSize = 200;

    public async Task AppendAsync(AuditLog entry, CancellationToken cancellationToken)
    {
        // A context of its own: the entry is committed independently of the request's unit of work.
        await using var context = await contextFactory.CreateDbContextAsync(cancellationToken);
        context.AuditLogs.Add(entry);
        await context.SaveChangesAsync(cancellationToken);
    }

    public async Task<PagedResult<AuditLog>> GetPageAsync(AuditLogQuery query, CancellationToken cancellationToken)
    {
        // The upper bound keeps (page - 1) * pageSize inside the int range.
        var page = Math.Clamp(query.Page, 1, int.MaxValue / MaxPageSize);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);

        await using var context = await contextFactory.CreateDbContextAsync(cancellationToken);
        var logs = context.AuditLogs.AsNoTracking();

        if (Enum.TryParse<AuditAction>(query.Action, ignoreCase: true, out var action))
        {
            logs = logs.Where(log => log.Action == action);
        }

        if (!string.IsNullOrWhiteSpace(query.UserName))
        {
            var userName = query.UserName.Trim().ToLowerInvariant();
            logs = logs.Where(log => log.UserName != null && log.UserName.ToLower() == userName);
        }

        var totalCount = await logs.CountAsync(cancellationToken);
        var items = await logs
            .OrderByDescending(log => log.CreatedAtUtc)
            .ThenByDescending(log => log.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedResult<AuditLog>(items, page, pageSize, totalCount);
    }
}
