using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.Business.Services;

public static class CurrentUserExtensions
{
    /// <summary>The id of the signed-in user; fails with 401 when nobody is signed in.</summary>
    public static int RequireUserId(this ICurrentUser currentUser) =>
        currentUser.UserId ?? throw new UnauthenticatedException();
}
