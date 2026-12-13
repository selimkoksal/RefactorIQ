using RefactorIQ.Common.Dtos;

namespace RefactorIQ.Tests.Integration.Support;

/// <summary>A signed-in test user: an HTTP client that already sends the user's bearer token.</summary>
public sealed record ApiSession(HttpClient Client, UserDto User, string Token, string Password);
