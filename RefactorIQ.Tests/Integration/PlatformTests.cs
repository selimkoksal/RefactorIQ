using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>Cross-cutting behaviour of the HTTP pipeline: health, catalogue, error format, headers, API description.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class PlatformTests(IntegrationFixture fixture)
{
    [Fact]
    public async Task Health_endpoint_is_public_and_checks_the_database()
    {
        var response = await fixture.Factory.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Only_csharp_is_offered_as_a_language()
    {
        var session = await fixture.RegisterAsync();

        var languages = await (await session.Client.GetAsync("/api/languages")).ReadAsync<List<LanguageDto>>();

        var language = Assert.Single(languages);
        Assert.Equal(("csharp", "C#"), (language.Id, language.DisplayName));
        Assert.Equal([".cs"], language.FileExtensions);
    }

    [Fact]
    public async Task Rule_catalogue_lists_twelve_rules_eight_of_them_with_an_automatic_fix()
    {
        var session = await fixture.RegisterAsync();

        var rules = await (await session.Client.GetAsync("/api/rules?language=csharp")).ReadAsync<List<RuleDto>>();
        var unsupported = await session.Client.GetAsync("/api/rules?language=java");
        var samples = await (await session.Client.GetAsync("/api/languages/csharp/samples")).ReadAsync<List<CodeSampleDto>>();

        Assert.Equal(
            ["RF001", "RF002", "RF003", "RF004", "RF005", "RF006", "RF007", "RF008", "RF009", "RF010", "RF011", "RF012"],
            rules.Select(rule => rule.Id));
        Assert.Equal(
            ["RF001", "RF002", "RF003", "RF008", "RF009", "RF010", "RF011", "RF012"],
            rules.Where(rule => rule.SupportsAutoFix).Select(rule => rule.Id));
        Assert.All(rules, rule => Assert.False(string.IsNullOrWhiteSpace(rule.Description)));
        await unsupported.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.LanguageUnsupported);
        Assert.Equal(13, samples.Count);
    }

    [Fact]
    public async Task Unknown_api_routes_and_malformed_bodies_use_the_same_error_format()
    {
        var session = await fixture.RegisterAsync();

        var unknown = await session.Client.GetAsync("/api/does-not-exist");
        var malformed = await session.Client.PostAsync(
            "/api/analyses", new StringContent("{ not json", System.Text.Encoding.UTF8, "application/json"));

        await unknown.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.RouteNotFound);
        await malformed.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);
    }

    [Fact]
    public async Task Responses_carry_defensive_headers()
    {
        var client = fixture.Factory.CreateClient();
        var ordinary = await client.GetAsync("/health");
        // This answer is written by the exception handler, which clears the headers set before it ran.
        var error = await client.PostAsync(
            "/api/auth/login", new LoginRequest("nobody_" + Guid.NewGuid().ToString("N")[..8], IntegrationFixture.NewPassword()));

        Assert.Equal(HttpStatusCode.Unauthorized, error.StatusCode);
        foreach (var response in new[] { ordinary, error })
        {
            Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
            Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
            Assert.Equal("no-referrer", response.Headers.GetValues("Referrer-Policy").Single());
        }
    }

    [Fact]
    public async Task An_unexpected_failure_is_answered_with_a_generic_error_and_no_internal_details()
    {
        await using var factory = fixture.Factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddScoped<IDashboardService, FailingDashboardService>()));
        var session = await fixture.RegisterAsync();
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);

        var response = await client.GetAsync("/api/dashboard");
        var body = await response.Content.ReadAsStringAsync();

        await response.AssertProblemAsync(HttpStatusCode.InternalServerError, ErrorCodes.Unexpected);
        Assert.DoesNotContain(FailingDashboardService.InternalDetail, body, StringComparison.Ordinal);
        Assert.DoesNotContain(nameof(InvalidOperationException), body, StringComparison.Ordinal);

        await using var context = fixture.CreateContext();
        Assert.True(await context.AuditLogs.AnyAsync(log => log.Action == AuditAction.ApplicationError && log.UserId == session.User.Id));
    }

    /// <summary>Stands in for any bug in a service: an exception that is not one of the application's own.</summary>
    private sealed class FailingDashboardService : IDashboardService
    {
        public const string InternalDetail = "internal detail that must stay on the server";

        public Task<DashboardDto> GetAsync(CancellationToken cancellationToken) =>
            throw new InvalidOperationException(InternalDetail);
    }

    [Fact]
    public async Task Swagger_describes_the_api_and_its_bearer_authentication()
    {
        var json = await fixture.Factory.CreateClient().GetStringAsync("/swagger/v1/swagger.json");
        using var document = JsonDocument.Parse(json);
        var paths = document.RootElement.GetProperty("paths").EnumerateObject().Select(path => path.Name).ToList();

        Assert.Contains("/api/auth/login", paths);
        Assert.Contains("/api/analyses/{id}/refactor/apply", paths);
        Assert.Contains("/api/admin/logs", paths);
        Assert.Equal("bearer", document.RootElement.GetProperty("components").GetProperty("securitySchemes").GetProperty("bearer").GetProperty("scheme").GetString());
    }
}
