using RefactorIQ.Common.Entities;

namespace RefactorIQ.DataAccess.Interfaces;

public interface IRefactoringSuggestionRepository : IGenericRepository<RefactoringSuggestion>
{
    /// <summary>Number of refactorings currently applied across all analyses of a user.</summary>
    Task<int> CountAppliedAsync(int userId, CancellationToken cancellationToken);
}
