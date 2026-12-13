using Microsoft.AspNetCore.Identity;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

public class DemoAccountSeeder(IUserRepository users, IUnitOfWork unitOfWork, IPasswordHasher<User> passwordHasher)
    : IDemoAccountSeeder
{
    public async Task SeedAsync(string adminPassword, string demoPassword, CancellationToken cancellationToken)
    {
        await EnsureAsync("admin", "admin@refactoriq.local", UserRole.Admin, adminPassword, cancellationToken);
        await EnsureAsync("demo", "demo@refactoriq.local", UserRole.User, demoPassword, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    private async Task EnsureAsync(string userName, string email, UserRole role, string password, CancellationToken cancellationToken)
    {
        var normalizedUserName = userName.ToUpperInvariant();
        if (await users.AnyAsync(user => user.NormalizedUserName == normalizedUserName, cancellationToken))
        {
            return;
        }

        var user = new User
        {
            UserName = userName,
            NormalizedUserName = normalizedUserName,
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            Role = role,
            IsDemoAccount = true, // lets the reset script delete demo data without touching real users
            CreatedAtUtc = DateTime.UtcNow
        };
        user.PasswordHash = passwordHasher.HashPassword(user, password);
        users.Add(user);
    }
}
