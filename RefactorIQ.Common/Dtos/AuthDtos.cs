using System.ComponentModel.DataAnnotations;

namespace RefactorIQ.Common.Dtos;

public sealed record RegisterRequest(
    [Required, StringLength(50, MinimumLength = 3), RegularExpression("^[A-Za-z0-9_.-]+$")] string UserName,
    [Required, EmailAddress, StringLength(254)] string Email,
    [Required, StringLength(100, MinimumLength = 8)] string Password);

public sealed record LoginRequest(
    [Required, StringLength(254)] string UserNameOrEmail,
    [Required, StringLength(100)] string Password);

/// <summary>Public view of a user. Never contains the password hash.</summary>
public sealed record UserDto(int Id, string UserName, string Email, string Role);

public sealed record AuthResponse(string Token, DateTime ExpiresAtUtc, UserDto User);
