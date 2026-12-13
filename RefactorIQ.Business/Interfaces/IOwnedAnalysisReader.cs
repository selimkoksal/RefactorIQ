using RefactorIQ.Common.Entities;

namespace RefactorIQ.Business.Interfaces;

/// <summary>
/// Loads an analysis only for its owner (resource ownership). Used inside the Business layer by every
/// service that reads or changes a stored analysis; an analysis of another user is reported as "not found".
/// </summary>
public interface IOwnedAnalysisReader
{
    Task<Analysis> GetAsync(int id, CancellationToken cancellationToken);
}
