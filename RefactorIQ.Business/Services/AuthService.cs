using Microsoft.AspNetCore.Identity;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

public class AuthService(
    IUserRepository users,
    IUnitOfWork unitOfWork,
    IPasswordHasher<User> passwordHasher,
    ITokenService tokenService,
    IAuditLogService audit,
    ICurrentUser currentUser) : IAuthService
{
    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        var userName = request.UserName.Trim();
        var email = request.Email.Trim();
        var normalizedUserName = Normalize(userName);
        var normalizedEmail = Normalize(email);

        if (await users.AnyAsync(user => user.NormalizedUserName == normalizedUserName, cancellationToken))
        {
            throw new ConflictException(ErrorCodes.UserNameTaken, "This user name is already taken.");
        }

        if (await users.AnyAsync(user => user.NormalizedEmail == normalizedEmail, cancellationToken))
        {
            throw new ConflictException(ErrorCodes.EmailTaken, "This e-mail address is already registered.");
        }

        var user = new User
        {
            UserName = userName,
            NormalizedUserName = normalizedUserName,
            Email = email,
            NormalizedEmail = normalizedEmail,
            Role = UserRole.User, // a role can never be chosen by the person registering
            CreatedAtUtc = DateTime.UtcNow
        };
        // Salted, iterated hash (PBKDF2). The plain password is never stored or logged.
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);

        users.Add(user);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await audit.WriteAsync(AuditAction.UserRegistered, true, entityType: nameof(User), entityId: user.Id, userId: user.Id, userName: user.UserName);

        return ToResponse(user);
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        var login = request.UserNameOrEmail.Trim();
        var user = await users.FindByLoginAsync(Normalize(login), cancellationToken);

        var verification = user is null
            ? PasswordVerificationResult.Failed
            : passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);

        if (user is null || verification == PasswordVerificationResult.Failed)
        {
            // The same status and message for "unknown user" and "wrong password": the answer does not say
            // which one was wrong. (Registration still reports a taken name, by design.)
            await audit.WriteAsync(AuditAction.LoginFailed, false, "Invalid credentials.", userId: user?.Id, userName: login);
            throw new InvalidCredentialsException();
        }

        if (!user.IsActive)
        {
            await audit.WriteAsync(AuditAction.LoginFailed, false, "Account is disabled.", userId: user.Id, userName: user.UserName);
            throw new UnauthenticatedException(ErrorCodes.AccountDisabled, "This account is disabled.");
        }

        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        }

        user.LastLoginAtUtc = DateTime.UtcNow;
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await audit.WriteAsync(AuditAction.LoginSucceeded, true, userId: user.Id, userName: user.UserName);

        return ToResponse(user);
    }

    public async Task<UserDto> GetCurrentUserAsync(CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(currentUser.RequireUserId(), cancellationToken);
        if (user is null || !user.IsActive)
        {
            // A valid token for an account that was removed or disabled in the meantime.
            throw new UnauthenticatedException();
        }

        return ToDto(user);
    }

    private AuthResponse ToResponse(User user)
    {
        var dto = ToDto(user);
        var token = tokenService.CreateToken(dto);
        return new AuthResponse(token.Value, token.ExpiresAtUtc, dto);
    }

    // The entity (with its password hash) never leaves this layer; only this DTO does.
    private static UserDto ToDto(User user) => new(user.Id, user.UserName, user.Email, user.Role.ToString());

    // Invariant upper case: the machine culture (tr-TR: i -> İ) must not influence comparisons.
    private static string Normalize(string value) => value.ToUpperInvariant();
}
