using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess.Concrete;

public class RefactoringSuggestionRepository(RefactorDbContext context)
    : GenericRepository<RefactoringSuggestion>(context), IRefactoringSuggestionRepository
{
    public Task<int> CountAppliedAsync(int userId, CancellationToken cancellationToken) =>
        Set.CountAsync(
            suggestion => suggestion.AppliedStatus == RefactoringStatus.Applied && suggestion.CodeSmell.Analysis.UserId == userId,
            cancellationToken);
}
