using System.Net;
using System.Net.Http.Headers;
using Npgsql;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Data;
using RefactorIQ.Tests.Support;

namespace RefactorIQ.Tests.Integration.Support;

/// <summary>
/// One real PostgreSQL test database for the whole integration run:
/// the schema is dropped, rebuilt by the EF Core migrations, and the real application is started on top of it.
/// No in-memory provider and no mocks of the database - what passes here works on PostgreSQL.
/// </summary>
public sealed class IntegrationFixture : IAsyncLifetime
{
    public const string CollectionName = "Integration";
    public const string AdminUserName = "admin";

    public string ConnectionString { get; } = TestSettings.TestConnectionString;

    /// <summary>Random per run; the seeded administrator of the test database gets this password.</summary>
    public string AdminPassword { get; } = NewPassword();

    /// <summary>Random per run, so tests can also create tokens the application must accept or reject.</summary>
    public string JwtSigningKey { get; } = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");

    public IReadOnlyList<string> AppliedMigrations { get; private set; } = [];

    public ApiFactory Factory { get; private set; } = null!;

    public async Task InitializeAsync()
    {
        TestDatabaseGuard.EnsureTestDatabaseName(new NpgsqlConnectionStringBuilder(ConnectionString).Database);

        await RecreateSchemaAsync();
        AppliedMigrations = await DatabaseMigrator.MigrateAsync(ConnectionString, CancellationToken.None);

        // The hosted application reads its configuration like in production; environment variables
        // take precedence, so it runs against the test database with throw-away secrets.
        Environment.SetEnvironmentVariable("ConnectionStrings__Default", ConnectionString);
        Environment.SetEnvironmentVariable("Jwt__SigningKey", JwtSigningKey);
        Environment.SetEnvironmentVariable("Seed__AdminPassword", AdminPassword);
        Environment.SetEnvironmentVariable("Seed__DemoPassword", NewPassword());

        Factory = new ApiFactory();
        using var client = Factory.CreateClient(); // starts the application (schema check + seeding)
    }

    public async Task DisposeAsync() => await Factory.DisposeAsync();

    public RefactorDbContext CreateContext() => DatabaseMigrator.CreateContext(ConnectionString);

    public async Task<NpgsqlConnection> OpenConnectionAsync()
    {
        var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await TestDatabaseGuard.EnsureConnectedToTestDatabaseAsync(connection);
        return connection;
    }

    /// <summary>Registers a brand-new user through the API and returns a client that is signed in as that user.</summary>
    public async Task<ApiSession> RegisterAsync(string namePrefix = "user")
    {
        var userName = $"{namePrefix}_{Guid.NewGuid():N}"[..(namePrefix.Length + 9)];
        var password = NewPassword();
        var client = Factory.CreateClient();

        var response = await client.PostAsync("/api/auth/register", new RegisterRequest(userName, userName + "@example.test", password));
        var auth = await response.ReadAsync<AuthResponse>(HttpStatusCode.Created);
        return SignIn(client, auth, password);
    }

    public async Task<ApiSession> LoginAdminAsync()
    {
        var client = Factory.CreateClient();
        var response = await client.PostAsync("/api/auth/login", new LoginRequest(AdminUserName, AdminPassword));
        return SignIn(client, await response.ReadAsync<AuthResponse>(), AdminPassword);
    }

    public static async Task<AnalysisDetailDto> AnalyzeAsync(ApiSession session, string source, string fileName = "Sample.cs")
    {
        var response = await session.Client.PostAsync("/api/analyses", new CreateAnalysisRequest("csharp", fileName, source));
        return await response.ReadAsync<AnalysisDetailDto>(HttpStatusCode.Created);
    }

    /// <summary>One of the sample files shipped with the C# language module.</summary>
    public static string Sample(string fileName) =>
        CSharpTestHost.Provider.Samples.Single(sample => sample.FileName == fileName).Content;

    public static string NewPassword() => "Tt1!" + Guid.NewGuid().ToString("N");

    private static ApiSession SignIn(HttpClient client, AuthResponse auth, string password)
    {
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return new ApiSession(client, auth.User, auth.Token, password);
    }

    private async Task RecreateSchemaAsync()
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await TestDatabaseGuard.EnsureConnectedToTestDatabaseAsync(connection); // asked from the server, not assumed

        await using var command = new NpgsqlCommand("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;", connection);
        await command.ExecuteNonQueryAsync();
    }
}

[CollectionDefinition(IntegrationFixture.CollectionName)]
public sealed class IntegrationCollection : ICollectionFixture<IntegrationFixture>;
