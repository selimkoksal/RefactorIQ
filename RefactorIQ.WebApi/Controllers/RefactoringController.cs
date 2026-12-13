using Microsoft.AspNetCore.Mvc;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;

namespace RefactorIQ.WebApi.Controllers;

/// <summary>Preview, apply and undo of automatic refactorings for one stored analysis.</summary>
[ApiController]
[Route("api/analyses/{id:int}/refactor")]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
public class RefactoringController(IRefactoringService refactoring) : ControllerBase
{
    /// <summary>Shows what would change. Nothing is stored.</summary>
    [HttpPost("preview")]
    [ProducesResponseType<RefactoringPreviewDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RefactoringPreviewDto>> Preview(int id, RefactorRequest request, CancellationToken cancellationToken) =>
        Ok(await refactoring.PreviewAsync(id, request, cancellationToken));

    /// <summary>Applies the fixes. Requires the version the client last saw; a stale version or preview gives 409.</summary>
    [HttpPost("apply")]
    [ProducesResponseType<RefactoringResultDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RefactoringResultDto>> Apply(int id, RefactorRequest request, CancellationToken cancellationToken) =>
        Ok(await refactoring.ApplyAsync(id, request, cancellationToken));

    /// <summary>Takes back the most recent apply operation.</summary>
    [HttpPost("undo")]
    [ProducesResponseType<RefactoringResultDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RefactoringResultDto>> Undo(int id, UndoRequest request, CancellationToken cancellationToken) =>
        Ok(await refactoring.UndoAsync(id, request, cancellationToken));
}
