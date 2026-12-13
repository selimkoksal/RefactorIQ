using RefactorIQ.Common.Dtos;

namespace RefactorIQ.Business.Interfaces;

public interface ICodeAnalysisService
{
    /// <summary>Analyses the submitted source and stores the result for the current user.</summary>
    Task<AnalysisDetailDto> CreateAsync(CreateAnalysisRequest request, CancellationToken cancellationToken);
}
