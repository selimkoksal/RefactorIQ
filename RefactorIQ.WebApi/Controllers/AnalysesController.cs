using System.Text;
using Microsoft.AspNetCore.Mvc;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.WebApi.Controllers;

/// <summary>Analysing source code and working with the stored analyses of the signed-in user.</summary>
[ApiController]
[Route("api/analyses")]
public class AnalysesController(ICodeAnalysisService analysis, IAnalysisHistoryService history) : ControllerBase
{
    /// <summary>Analyses the submitted source code. The code is parsed and inspected, never executed.</summary>
    [HttpPost]
    [ProducesResponseType<AnalysisDetailDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status408RequestTimeout)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status413PayloadTooLarge)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<AnalysisDetailDto>> Create(CreateAnalysisRequest request, CancellationToken cancellationToken)
    {
        var created = await analysis.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpGet]
    [ProducesResponseType<PagedResult<AnalysisSummaryDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<AnalysisSummaryDto>>> List(
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20, [FromQuery] string? search = null, CancellationToken cancellationToken = default) =>
        Ok(await history.GetPageAsync(new AnalysisQuery(page, pageSize, search), cancellationToken));

    [HttpGet("{id:int}")]
    [ProducesResponseType<AnalysisDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AnalysisDetailDto>> Get(int id, CancellationToken cancellationToken) =>
        Ok(await history.GetAsync(id, cancellationToken));

    [HttpGet("{id:int}/smells")]
    [ProducesResponseType<IReadOnlyList<CodeSmellDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<CodeSmellDto>>> GetSmells(
        int id, [FromQuery] string? severity, [FromQuery] string? ruleId, [FromQuery] bool? autoFixable, CancellationToken cancellationToken) =>
        Ok(await history.GetSmellsAsync(id, new SmellFilter(severity, ruleId, autoFixable), cancellationToken));

    /// <summary>Deletes an analysis. <paramref name="version"/> must be the version the client last saw (409 otherwise).</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, [FromQuery] uint? version, CancellationToken cancellationToken)
    {
        await history.DeleteAsync(id, version, cancellationToken);
        return NoContent();
    }

    /// <summary>Downloads the original or the refactored code as a text file.</summary>
    [HttpGet("{id:int}/download")]
    [Produces("text/plain")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Download(int id, [FromQuery] string version = "original", CancellationToken cancellationToken = default)
    {
        if (!Enum.TryParse<CodeVersion>(version, ignoreCase: true, out var codeVersion) || !Enum.IsDefined(codeVersion))
        {
            throw new RequestValidationException(ErrorCodes.ValidationFailed, "Version must be 'original' or 'refactored'.");
        }

        var file = await history.GetDownloadAsync(id, codeVersion, cancellationToken);
        // Sent as an attachment with a plain-text type: the browser saves it and never renders it as HTML.
        return File(Encoding.UTF8.GetBytes(file.Content), "text/plain; charset=utf-8", file.FileName);
    }
}
