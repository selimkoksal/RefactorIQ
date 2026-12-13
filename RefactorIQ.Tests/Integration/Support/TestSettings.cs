using Microsoft.Extensions.Configuration;

namespace RefactorIQ.Tests.Integration.Support;

/// <summary>
/// Connection strings for the integration tests. They come from the same .NET User Secrets store the
/// application uses (written by Scripts\Setup.ps1) or from environment variables - never from a file in
/// the repository. Read once, before the fixture points the hosted application at the test database.
/// </summary>
internal static class TestSettings
{
    private static readonly IConfiguration Configuration = new ConfigurationBuilder()
        .AddUserSecrets(typeof(Program).Assembly, optional: true)
        .AddEnvironmentVariables()
        .Build();

    /// <summary>Test role on the test database.</summary>
    public static readonly string TestConnectionString = Required("Test");

    /// <summary>Application role on the real database; used only by the role-privilege tests.</summary>
    public static readonly string MainConnectionString = Required("Default");

    private static string Required(string name) =>
        Configuration.GetConnectionString(name) is { Length: > 0 } value
            ? value
            : throw new InvalidOperationException(
                $"ConnectionStrings:{name} is not configured. Run Scripts\\Setup.ps1 before the integration tests.");
}
