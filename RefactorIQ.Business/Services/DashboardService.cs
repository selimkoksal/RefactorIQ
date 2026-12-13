using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

/// <summary>Every number comes from a database query over the current user's data - nothing is hard-coded.</summary>
public class DashboardService(
    IAnalysisRepository analyses,
    ICodeSmellRepository smells,
    IRefactoringSuggestionRepository suggestions,
    ICurrentUser currentUser) : IDashboardService
{
    private const int RecentCount = 5;

    public async Task<DashboardDto> GetAsync(CancellationToken cancellationToken)
    {
        var userId = currentUser.RequireUserId();

        var recent = await analyses.GetSummariesAsync(userId, new AnalysisQuery(Page: 1, PageSize: RecentCount), cancellationToken);

        return new DashboardDto(
            TotalAnalyses: recent.TotalCount,
            TotalSmells: await smells.CountAsync(smell => smell.Analysis.UserId == userId, cancellationToken),
            AutoFixableSmells: await smells.CountAsync(smell => smell.Analysis.UserId == userId && smell.IsAutoFixable, cancellationToken),
            AppliedRefactorings: await suggestions.CountAppliedAsync(userId, cancellationToken),
            SeverityDistribution: await smells.CountBySeverityAsync(userId, cancellationToken),
            RuleDistribution: await smells.CountByRuleAsync(userId, cancellationToken),
            RecentAnalyses: recent.Items);
    }
}
