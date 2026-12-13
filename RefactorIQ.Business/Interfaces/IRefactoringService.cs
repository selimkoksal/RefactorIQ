using RefactorIQ.Common.Dtos;

namespace RefactorIQ.Business.Interfaces;

public interface IRefactoringService
{
    /// <summary>Computes what applying the request would produce. Nothing is stored.</summary>
    Task<RefactoringPreviewDto> PreviewAsync(int analysisId, RefactorRequest request, CancellationToken cancellationToken);

    /// <summary>Recomputes the result on the server, validates it and stores it in one transaction.</summary>
    Task<RefactoringResultDto> ApplyAsync(int analysisId, RefactorRequest request, CancellationToken cancellationToken);

    /// <summary>Reverts the most recent apply operation.</summary>
    Task<RefactoringResultDto> UndoAsync(int analysisId, UndoRequest request, CancellationToken cancellationToken);
}
