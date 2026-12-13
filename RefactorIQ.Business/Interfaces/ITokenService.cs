using RefactorIQ.Common.Entities;

namespace RefactorIQ.Business.Interfaces;

public sealed record AccessToken(string Value, DateTime ExpiresAtUtc);

/// <summary>Issues the access token after a successful login. Implemented in the Web API (JWT).</summary>
public interface ITokenService
{
    AccessToken CreateToken(User user);
}
