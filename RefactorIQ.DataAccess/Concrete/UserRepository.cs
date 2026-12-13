using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Entities;
using RefactorIQ.Data;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.DataAccess.Concrete;

public class UserRepository(RefactorDbContext context) : GenericRepository<User>(context), IUserRepository
{
    public Task<User?> FindByLoginAsync(string normalizedLogin, CancellationToken cancellationToken) =>
        Set.FirstOrDefaultAsync(
            user => user.NormalizedUserName == normalizedLogin || user.NormalizedEmail == normalizedLogin,
            cancellationToken);
}
