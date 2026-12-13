using Microsoft.AspNetCore.Mvc;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;

namespace RefactorIQ.WebApi.Controllers;

/// <summary>What the installed language modules offer: languages, their rules and sample files.</summary>
[ApiController]
[Route("api")]
public class CatalogController(IRuleCatalogService catalog) : ControllerBase
{
    /// <summary>Supported programming languages. Only languages with a real implementation are listed.</summary>
    [HttpGet("languages")]
    [ProducesResponseType<IReadOnlyList<LanguageDto>>(StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<LanguageDto>> GetLanguages() => Ok(catalog.GetLanguages());

    [HttpGet("languages/{languageId}/samples")]
    [ProducesResponseType<IReadOnlyList<CodeSampleDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public ActionResult<IReadOnlyList<CodeSampleDto>> GetSamples(string languageId) => Ok(catalog.GetSamples(languageId));

    [HttpGet("rules")]
    [ProducesResponseType<IReadOnlyList<RuleDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public ActionResult<IReadOnlyList<RuleDto>> GetRules([FromQuery] string? language) => Ok(catalog.GetRules(language));
}
