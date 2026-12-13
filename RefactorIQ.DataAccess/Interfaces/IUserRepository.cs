using RefactorIQ.Common.Entities;

namespace RefactorIQ.DataAccess.Interfaces;

public interface IUserRepository : IGenericRepository<User>
{
    /// <summary>Finds a user by user name or e-mail (both already normalised to upper case).</summary>
    Task<User?> FindByLoginAsync(string normalizedLogin, CancellationToken cancellationToken);
}
