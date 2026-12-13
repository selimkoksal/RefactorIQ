using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess.Concrete;

public class AnalysisRepository(RefactorDbContext context) : GenericRepository<Analysis>(context), IAnalysisRepository
{
    private const int MaxPageSize = 100;

    public Task<Analysis?> GetOwnedWithDetailsAsync(int id, int userId, CancellationToken cancellationToken) =>
        Set.Include(analysis => analysis.CodeSmells.OrderBy(smell => smell.SpanStart).ThenBy(smell => smell.SpanLength).ThenBy(smell => smell.RuleId))
            .ThenInclude(smell => smell.Suggestions)
            // One query for the analysis and one for its children instead of a single huge join.
            .AsSplitQuery()
            .FirstOrDefaultAsync(analysis => analysis.Id == id && analysis.UserId == userId, cancellationToken);

    public async Task<PagedResult<AnalysisSummaryDto>> GetSummariesAsync(int userId, AnalysisQuery query, CancellationToken cancellationToken)
    {
        // The upper bound keeps (page - 1) * pageSize inside the int range.
        var page = Math.Clamp(query.Page, 1, int.MaxValue / MaxPageSize);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);

        var analyses = Set.AsNoTracking().Where(analysis => analysis.UserId == userId);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            // The search text is passed as a parameter; LIKE wildcards typed by the user are escaped.
            // Lower-casing both sides gives a case-insensitive match without any PostgreSQL-specific function
            // (for ASCII letters: the dedicated cluster uses locale C).
            var pattern = "%" + EscapeLike(query.Search.Trim().ToLowerInvariant()) + "%";
            analyses = analyses.Where(analysis => EF.Functions.Like(analysis.FileName.ToLower(), pattern, "\\"));
        }

        var totalCount = await analyses.CountAsync(cancellationToken);
        var rows = await analyses
            .OrderByDescending(analysis => analysis.CreatedAtUtc)
            .ThenByDescending(analysis => analysis.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(analysis => new
            {
                analysis.Id,
                analysis.FileName,
                analysis.Language,
                analysis.Status,
                analysis.SourceStatus,
                analysis.LineCount,
                SmellCount = analysis.CodeSmells.Count,
                AutoFixableCount = analysis.CodeSmells.Count(smell => smell.IsAutoFixable),
                AppliedCount = analysis.CodeSmells.Count(smell => smell.Status == SmellStatus.Fixed),
                HasRefactoredCode = analysis.RefactoredCode != null,
                analysis.CreatedAtUtc,
                analysis.UpdatedAtUtc
            })
            .ToListAsync(cancellationToken);

        var items = rows
            .Select(row => new AnalysisSummaryDto(
                row.Id, row.FileName, row.Language, row.Status.ToString(), row.SourceStatus.ToString(), row.LineCount,
                row.SmellCount, row.AutoFixableCount, row.AppliedCount, row.HasRefactoredCode, row.CreatedAtUtc, row.UpdatedAtUtc))
            .ToList();

        return new PagedResult<AnalysisSummaryDto>(items, page, pageSize, totalCount);
    }

    private static string EscapeLike(string text) =>
        text.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);
}
