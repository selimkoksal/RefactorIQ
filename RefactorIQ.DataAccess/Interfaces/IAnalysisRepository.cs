using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.DataAccess.Interfaces;

public interface IAnalysisRepository : IGenericRepository<Analysis>
{
    /// <summary>
    /// Loads an analysis with its findings and suggestions, but only if it belongs to the given user.
    /// The entity is tracked, so changes made to it are saved by the unit of work.
    /// </summary>
    Task<Analysis?> GetOwnedWithDetailsAsync(int id, int userId, CancellationToken cancellationToken);

    /// <summary>
    /// One page of the user's history, newest first. Projected in the database so the (large)
    /// source code columns are not loaded just to show a list.
    /// </summary>
    Task<PagedResult<AnalysisSummaryDto>> GetSummariesAsync(int userId, AnalysisQuery query, CancellationToken cancellationToken);
}
