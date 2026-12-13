using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess.Concrete;

public class CodeSmellRepository(RefactorDbContext context) : GenericRepository<CodeSmell>(context), ICodeSmellRepository
{
    public async Task<IReadOnlyList<CodeSmell>> ListByAnalysisAsync(int analysisId, SmellFilter filter, CancellationToken cancellationToken)
    {
        var smells = Set.AsNoTracking().Include(smell => smell.Suggestions).Where(smell => smell.AnalysisId == analysisId);

        if (Enum.TryParse<Severity>(filter.Severity, ignoreCase: true, out var severity))
        {
            smells = smells.Where(smell => smell.Severity == severity);
        }

        if (!string.IsNullOrWhiteSpace(filter.RuleId))
        {
            smells = smells.Where(smell => smell.RuleId == filter.RuleId);
        }

        if (filter.AutoFixable is { } autoFixable)
        {
            smells = smells.Where(smell => smell.IsAutoFixable == autoFixable);
        }

        return await smells
            .OrderBy(smell => smell.SpanStart).ThenBy(smell => smell.SpanLength).ThenBy(smell => smell.RuleId)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<CountByKeyDto>> CountBySeverityAsync(int userId, CancellationToken cancellationToken)
    {
        var groups = await Set
            .Where(smell => smell.Analysis.UserId == userId)
            .GroupBy(smell => smell.Severity)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToListAsync(cancellationToken);

        return groups.OrderByDescending(group => group.Key).Select(group => new CountByKeyDto(group.Key.ToString(), group.Count)).ToList();
    }

    public async Task<IReadOnlyList<CountByKeyDto>> CountByRuleAsync(int userId, CancellationToken cancellationToken)
    {
        // Grouping and counting run in the database; only one small row per rule comes back.
        var groups = await Set
            .Where(smell => smell.Analysis.UserId == userId)
            .GroupBy(smell => smell.RuleId)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToListAsync(cancellationToken);

        return groups.OrderBy(group => group.Key, StringComparer.Ordinal).Select(group => new CountByKeyDto(group.Key, group.Count)).ToList();
    }
}
