namespace RefactorIQ.Common.Dtos;

public sealed record CountByKeyDto(string Key, int Count);

public sealed record DashboardDto(
    int TotalAnalyses,
    int TotalSmells,
    int AutoFixableSmells,
    int AppliedRefactorings,
    IReadOnlyList<CountByKeyDto> SeverityDistribution,
    IReadOnlyList<CountByKeyDto> RuleDistribution,
    IReadOnlyList<AnalysisSummaryDto> RecentAnalyses);

public sealed record AuditLogQuery(int Page = 1, int PageSize = 50, string? Action = null, string? UserName = null);

public sealed record AuditLogDto(
    int Id,
    DateTime CreatedAtUtc,
    string? UserName,
    string Action,
    string? EntityType,
    int? EntityId,
    bool Success,
    string? Message,
    string? IpAddress);
