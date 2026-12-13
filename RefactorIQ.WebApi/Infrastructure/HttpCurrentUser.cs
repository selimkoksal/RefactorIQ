using System.Diagnostics;
using System.Globalization;
using RefactorIQ.Business.Interfaces;

namespace RefactorIQ.WebApi.Infrastructure;

/// <summary>Reads the current user from the validated JWT of the HTTP request.</summary>
public sealed class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private HttpContext? Context => accessor.HttpContext;

    public int? UserId =>
        int.TryParse(Context?.User.FindFirst(JwtTokenService.UserIdClaim)?.Value, NumberStyles.None, CultureInfo.InvariantCulture, out var id)
            ? id
            : null;

    public string? UserName => Context?.User.FindFirst(JwtTokenService.UserNameClaim)?.Value;

    public string? IpAddress => Context?.Connection.RemoteIpAddress?.ToString();

    public string? TraceId => Activity.Current?.Id ?? Context?.TraceIdentifier;
}
