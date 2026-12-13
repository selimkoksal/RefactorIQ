namespace RefactorIQ.Business.Interfaces;

/// <summary>
/// Who is making the current request. Business code depends on this abstraction, not on HttpContext,
/// so it can be used and tested without ASP.NET Core (Dependency Inversion).
/// </summary>
public interface ICurrentUser
{
    int? UserId { get; }

    string? UserName { get; }

    string? IpAddress { get; }

    string? TraceId { get; }
}
