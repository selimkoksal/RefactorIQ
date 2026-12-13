using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;

namespace RefactorIQ.Business.Interfaces;

/// <summary>Reading and deleting stored analyses. Every method only ever touches the current user's data.</summary>
public interface IAnalysisHistoryService
{
    Task<PagedResult<AnalysisSummaryDto>> GetPageAsync(AnalysisQuery query, CancellationToken cancellationToken);

    Task<AnalysisDetailDto> GetAsync(int id, CancellationToken cancellationToken);

    Task<IReadOnlyList<CodeSmellDto>> GetSmellsAsync(int id, SmellFilter filter, CancellationToken cancellationToken);

    Task DeleteAsync(int id, uint? expectedVersion, CancellationToken cancellationToken);

    Task<FileDownload> GetDownloadAsync(int id, CodeVersion version, CancellationToken cancellationToken);
}
