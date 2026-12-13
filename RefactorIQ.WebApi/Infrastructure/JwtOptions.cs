using System.Text;

namespace RefactorIQ.WebApi.Infrastructure;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";
    private const int MinimumKeyBytes = 32; // 256 bits for HMAC-SHA256

    public string Issuer { get; set; } = string.Empty;

    public string Audience { get; set; } = string.Empty;

    public int LifetimeMinutes { get; set; } = 60;

    /// <summary>Comes from User Secrets or an environment variable - never from a file in the repository.</summary>
    public string SigningKey { get; set; } = string.Empty;

    public byte[] GetKeyBytes()
    {
        var bytes = Encoding.UTF8.GetBytes(SigningKey);
        if (bytes.Length < MinimumKeyBytes)
        {
            throw new InvalidOperationException(
                "Jwt:SigningKey is missing or shorter than 32 bytes. Run Scripts\\Setup.ps1 or see appsettings.Example.md.");
        }

        return bytes;
    }
}
