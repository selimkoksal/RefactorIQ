using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;

namespace RefactorIQ.WebApi.Controllers;

/// <summary>Audit trail. Administrators only - enforced by the server, whatever the UI shows.</summary>
[ApiController]
[Route("api/admin/logs")]
[Authorize(Roles = nameof(UserRole.Admin))]
public class AdminLogsController(IAuditLogService auditLogs) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<PagedResult<AuditLogDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<PagedResult<AuditLogDto>>> Get(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        [FromQuery] string? action = null,
        [FromQuery] string? userName = null,
        CancellationToken cancellationToken = default) =>
        Ok(await auditLogs.GetPageAsync(new AuditLogQuery(page, pageSize, action, userName), cancellationToken));
}
