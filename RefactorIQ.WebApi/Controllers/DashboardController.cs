using Microsoft.AspNetCore.Mvc;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;

namespace RefactorIQ.WebApi.Controllers;

[ApiController]
[Route("api/dashboard")]
public class DashboardController(IDashboardService dashboard) : ControllerBase
{
    /// <summary>Statistics of the signed-in user, computed from the stored analyses.</summary>
    [HttpGet]
    [ProducesResponseType<DashboardDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<DashboardDto>> Get(CancellationToken cancellationToken) =>
        Ok(await dashboard.GetAsync(cancellationToken));
}
