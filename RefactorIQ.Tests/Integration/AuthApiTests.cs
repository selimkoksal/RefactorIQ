using System.Net;
using System.Net.Http.Headers;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Tests.Integration.Support;
using RefactorIQ.WebApi.Infrastructure;

namespace RefactorIQ.Tests.Integration;

/// <summary>Registration, login and token validation through the real HTTP pipeline.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class AuthApiTests(IntegrationFixture fixture)
{
    [Fact]
    public async Task Register_creates_a_user_and_returns_a_working_token()
    {
        var session = await fixture.RegisterAsync();

        var me = await (await session.Client.GetAsync("/api/auth/me")).ReadAsync<UserDto>();

        Assert.Equal(session.User, me);
        Assert.Equal("User", me.Role);
    }

    [Fact]
    public async Task Password_is_stored_only_as_a_salted_hash_and_never_returned()
    {
        var client = fixture.Factory.CreateClient();
        var name = "stored_" + Guid.NewGuid().ToString("N")[..8];
        var password = IntegrationFixture.NewPassword();

        var response = await client.PostAsync("/api/auth/register", new RegisterRequest(name, name + "@example.test", password));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.DoesNotContain(password, body, StringComparison.Ordinal);
        Assert.DoesNotContain("passwordHash", body, StringComparison.OrdinalIgnoreCase);

        await using var context = fixture.CreateContext();
        var user = await context.Users.SingleAsync(candidate => candidate.UserName == name);
        Assert.NotEqual(password, user.PasswordHash);
        Assert.DoesNotContain(password, user.PasswordHash, StringComparison.Ordinal);
        Assert.Equal(
            PasswordVerificationResult.Success,
            new PasswordHasher<User>().VerifyHashedPassword(user, user.PasswordHash, password));
    }

    [Fact]
    public async Task A_role_sent_by_the_client_is_ignored()
    {
        var client = fixture.Factory.CreateClient();
        var name = "role_" + Guid.NewGuid().ToString("N")[..8];
        var json = $$"""{"userName":"{{name}}","email":"{{name}}@example.test","password":"{{IntegrationFixture.NewPassword()}}","role":"Admin","isAdmin":true}""";

        var response = await client.PostAsync("/api/auth/register", new StringContent(json, Encoding.UTF8, "application/json"));
        var auth = await response.ReadAsync<AuthResponse>(HttpStatusCode.Created);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);

        Assert.Equal("User", auth.User.Role);
        await (await client.GetAsync("/api/admin/logs")).AssertProblemAsync(HttpStatusCode.Forbidden, ErrorCodes.Forbidden);
    }

    [Fact]
    public async Task User_name_and_email_must_be_unique_ignoring_case()
    {
        var existing = await fixture.RegisterAsync("Unique");
        var client = fixture.Factory.CreateClient();
        var password = IntegrationFixture.NewPassword();

        var sameName = await client.PostAsync(
            "/api/auth/register", new RegisterRequest(existing.User.UserName.ToUpperInvariant(), "other_" + existing.User.Email, password));
        var sameEmail = await client.PostAsync(
            "/api/auth/register", new RegisterRequest("x" + existing.User.UserName, existing.User.Email.ToUpperInvariant(), password));

        await sameName.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.UserNameTaken);
        await sameEmail.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.EmailTaken);
    }

    [Fact]
    public async Task User_names_are_compared_culture_independently()
    {
        // In Turkish culture "i".ToUpper() is "İ"; with invariant casing "ilker" and "ILKER" are the same name.
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var client = fixture.Factory.CreateClient();
        var first = await client.PostAsync(
            "/api/auth/register", new RegisterRequest("ilkin_" + suffix, $"a_{suffix}@example.test", IntegrationFixture.NewPassword()));
        var second = await client.PostAsync(
            "/api/auth/register", new RegisterRequest("ILKIN_" + suffix, $"b_{suffix}@example.test", IntegrationFixture.NewPassword()));

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        await second.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.UserNameTaken);
    }

    [Fact]
    public async Task Invalid_registration_data_is_reported_per_field()
    {
        var client = fixture.Factory.CreateClient();

        var response = await client.PostAsync("/api/auth/register", new RegisterRequest("a b", "not-an-email", "short"));
        var body = await response.Content.ReadAsStringAsync();

        await response.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);
        Assert.Contains("\"UserName\"", body, StringComparison.Ordinal);
        Assert.Contains("\"Email\"", body, StringComparison.Ordinal);
        Assert.Contains("\"Password\"", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Login_works_with_user_name_or_email()
    {
        var session = await fixture.RegisterAsync();
        var client = fixture.Factory.CreateClient();

        var byName = await client.PostAsync("/api/auth/login", new LoginRequest(session.User.UserName.ToUpperInvariant(), session.Password));
        var byEmail = await client.PostAsync("/api/auth/login", new LoginRequest(session.User.Email, session.Password));

        Assert.Equal(session.User, (await byName.ReadAsync<AuthResponse>()).User);
        Assert.Equal(session.User, (await byEmail.ReadAsync<AuthResponse>()).User);
    }

    [Fact]
    public async Task Wrong_password_and_unknown_user_get_the_same_answer_and_are_audited()
    {
        var session = await fixture.RegisterAsync();
        var client = fixture.Factory.CreateClient();
        var wrongPassword = IntegrationFixture.NewPassword();

        var wrong = await client.PostAsync("/api/auth/login", new LoginRequest(session.User.UserName, wrongPassword));
        var unknown = await client.PostAsync("/api/auth/login", new LoginRequest("nobody_" + Guid.NewGuid().ToString("N")[..8], wrongPassword));

        await wrong.AssertProblemAsync(HttpStatusCode.Unauthorized, ErrorCodes.InvalidCredentials);
        await unknown.AssertProblemAsync(HttpStatusCode.Unauthorized, ErrorCodes.InvalidCredentials);

        await using var context = fixture.CreateContext();
        var entry = await context.AuditLogs.SingleAsync(log => log.Action == AuditAction.LoginFailed && log.UserId == session.User.Id);
        Assert.False(entry.Success);
        Assert.DoesNotContain(wrongPassword, entry.Message ?? string.Empty, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Login_names_with_control_characters_are_refused_before_any_query_or_log_entry()
    {
        var client = fixture.Factory.CreateClient();

        foreach (var login in new[] { "admin\nforged log line", "admin\0", "tab\there" })
        {
            var response = await client.PostAsync("/api/auth/login", new LoginRequest(login, IntegrationFixture.NewPassword()));

            await response.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);
        }

        await using var context = fixture.CreateContext();
        Assert.False(await context.AuditLogs.AnyAsync(log => log.UserName != null && log.UserName.StartsWith("admin\n")));
    }

    // Stateless JWT: a token issued earlier stays valid on other endpoints until it expires (documented limit).
    [Fact]
    public async Task A_disabled_account_cannot_log_in_and_its_session_is_not_restored()
    {
        var session = await fixture.RegisterAsync();
        await using (var context = fixture.CreateContext())
        {
            await context.Users.Where(user => user.Id == session.User.Id)
                .ExecuteUpdateAsync(update => update.SetProperty(user => user.IsActive, false));
        }

        var login = await fixture.Factory.CreateClient().PostAsync("/api/auth/login", new LoginRequest(session.User.UserName, session.Password));
        var me = await session.Client.GetAsync("/api/auth/me");

        await login.AssertProblemAsync(HttpStatusCode.Unauthorized, ErrorCodes.AccountDisabled);
        await me.AssertProblemAsync(HttpStatusCode.Unauthorized, ErrorCodes.Unauthenticated);
    }

    [Theory]
    [InlineData("/api/auth/me")]
    [InlineData("/api/analyses")]
    [InlineData("/api/dashboard")]
    [InlineData("/api/languages")]
    [InlineData("/api/rules")]
    [InlineData("/api/admin/logs")]
    public async Task Every_endpoint_requires_authentication(string url)
    {
        var response = await fixture.Factory.CreateClient().GetAsync(url);

        await response.AssertProblemAsync(HttpStatusCode.Unauthorized, ErrorCodes.Unauthenticated);
    }

    [Fact]
    public async Task Tokens_that_are_forged_expired_or_meant_for_another_audience_are_rejected()
    {
        var session = await fixture.RegisterAsync();
        var user = session.User with { Role = nameof(UserRole.Admin) };

        string Token(Action<JwtOptions> change)
        {
            var options = new JwtOptions { Issuer = "RefactorIQ", Audience = "RefactorIQ.Client", LifetimeMinutes = 60, SigningKey = fixture.JwtSigningKey };
            change(options);
            return new JwtTokenService(Options.Create(options)).CreateToken(user).Value;
        }

        async Task<HttpResponseMessage> CallAsync(string token)
        {
            var client = fixture.Factory.CreateClient();
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return await client.GetAsync("/api/admin/logs");
        }

        // Control: with the real key the forged "Admin" claim would work - which is exactly why the key must stay secret.
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(Token(_ => { }))).StatusCode);

        Assert.Equal(HttpStatusCode.Unauthorized, (await CallAsync(Token(options => options.SigningKey = new string('k', 64)))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await CallAsync(Token(options => options.LifetimeMinutes = -5))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await CallAsync(Token(options => options.Audience = "SomeOtherApp"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await CallAsync(Token(options => options.Issuer = "SomeoneElse"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await CallAsync(session.Token[..^3] + "abc")).StatusCode); // tampered signature
        Assert.Equal(HttpStatusCode.Unauthorized, (await CallAsync("not-a-token")).StatusCode);
    }

    [Fact]
    public void A_short_signing_key_is_refused()
    {
        var options = new JwtOptions { SigningKey = "too-short" };

        Assert.Throws<InvalidOperationException>(() => options.GetKeyBytes());
    }
}
