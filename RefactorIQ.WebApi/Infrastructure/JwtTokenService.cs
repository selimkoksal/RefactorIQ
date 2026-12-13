using System.Globalization;
using System.Security.Claims;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.WebApi.Infrastructure;

/// <summary>
/// Creates the signed JSON Web Token. Lives in the Web API because JWT is an HTTP/transport detail;
/// the Business layer only knows the ITokenService abstraction.
/// </summary>
public sealed class JwtTokenService(IOptions<JwtOptions> options) : ITokenService
{
    public const string UserIdClaim = JwtRegisteredClaimNames.Sub;
    public const string UserNameClaim = "name";
    public const string RoleClaim = "role";

    private readonly JwtOptions _options = options.Value;

    public AccessToken CreateToken(User user)
    {
        var expiresAtUtc = DateTime.UtcNow.AddMinutes(_options.LifetimeMinutes);
        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = _options.Issuer,
            Audience = _options.Audience,
            Expires = expiresAtUtc,
            // Only what the server needs to recognise the caller - never the e-mail or anything secret.
            Subject = new ClaimsIdentity(
            [
                new Claim(UserIdClaim, user.Id.ToString(CultureInfo.InvariantCulture)),
                new Claim(UserNameClaim, user.UserName),
                new Claim(RoleClaim, user.Role.ToString())
            ]),
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(_options.GetKeyBytes()), SecurityAlgorithms.HmacSha256)
        };

        return new AccessToken(new JsonWebTokenHandler().CreateToken(descriptor), expiresAtUtc);
    }
}
