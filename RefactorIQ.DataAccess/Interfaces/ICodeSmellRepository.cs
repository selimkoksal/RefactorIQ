using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.DataAccess.Interfaces;

public interface ICodeSmellRepository : IGenericRepository<CodeSmell>
{
    Task<IReadOnlyList<CodeSmell>> ListByAnalysisAsync(int analysisId, SmellFilter filter, CancellationToken cancellationToken);

    Task<IReadOnlyList<CountByKeyDto>> CountBySeverityAsync(int userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<CountByKeyDto>> CountByRuleAsync(int userId, CancellationToken cancellationToken);
}
