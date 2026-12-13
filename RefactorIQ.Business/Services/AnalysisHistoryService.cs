using RefactorIQ.Business.Interfaces;
using RefactorIQ.Business.Mapping;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

public class AnalysisHistoryService(
    IOwnedAnalysisReader reader,
    IAnalysisRepository analyses,
    ICodeSmellRepository smells,
    IUnitOfWork unitOfWork,
    IAuditLogService audit,
    ICurrentUser currentUser) : IAnalysisHistoryService
{
    public Task<PagedResult<AnalysisSummaryDto>> GetPageAsync(AnalysisQuery query, CancellationToken cancellationToken) =>
        analyses.GetSummariesAsync(currentUser.RequireUserId(), query, cancellationToken);

    public async Task<AnalysisDetailDto> GetAsync(int id, CancellationToken cancellationToken) =>
        AnalysisMapper.ToDetail(await reader.GetAsync(id, cancellationToken));

    public async Task<IReadOnlyList<CodeSmellDto>> GetSmellsAsync(int id, SmellFilter filter, CancellationToken cancellationToken)
    {
        await reader.GetAsync(id, cancellationToken); // ownership check
        var found = await smells.ListByAnalysisAsync(id, filter, cancellationToken);
        return found.Select(AnalysisMapper.ToDto).ToList();
    }

    public async Task DeleteAsync(int id, uint? expectedVersion, CancellationToken cancellationToken)
    {
        var analysis = await reader.GetAsync(id, cancellationToken);
        OwnedAnalysisReader.EnsureVersion(analysis, expectedVersion, required: true);

        analyses.Remove(analysis); // findings and suggestions follow through the cascade
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await audit.WriteAsync(AuditAction.AnalysisDeleted, true, analysis.FileName, nameof(Analysis), id);
    }

    public async Task<FileDownload> GetDownloadAsync(int id, CodeVersion version, CancellationToken cancellationToken)
    {
        var analysis = await reader.GetAsync(id, cancellationToken);
        if (version == CodeVersion.Original)
        {
            return new FileDownload(analysis.FileName, "text/plain", analysis.OriginalCode);
        }

        if (analysis.RefactoredCode is null)
        {
            throw new NotFoundException(ErrorCodes.NoRefactoredCode, "This analysis has no refactored code yet.");
        }

        var extension = Path.GetExtension(analysis.FileName);
        var refactoredName = Path.GetFileNameWithoutExtension(analysis.FileName) + ".refactored" + extension;
        return new FileDownload(refactoredName, "text/plain", analysis.RefactoredCode);
    }
}
