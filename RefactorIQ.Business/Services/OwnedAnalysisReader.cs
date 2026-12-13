using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

/// <summary>
/// The single place where "may this user touch this analysis?" is decided (resource ownership).
/// History and refactoring services both go through it, so the rule cannot be forgotten in one of them.
/// </summary>
public class OwnedAnalysisReader(IAnalysisRepository analyses, ICurrentUser currentUser, IAuditLogService audit)
    : IOwnedAnalysisReader
{
    public async Task<Analysis> GetAsync(int id, CancellationToken cancellationToken)
    {
        var userId = currentUser.RequireUserId();
        var analysis = await analyses.GetOwnedWithDetailsAsync(id, userId, cancellationToken);
        if (analysis is not null)
        {
            return analysis;
        }

        if (await analyses.AnyAsync(candidate => candidate.Id == id, cancellationToken))
        {
            await audit.WriteAsync(
                AuditAction.UnauthorizedAccess, false, "Attempt to access an analysis of another user.", nameof(Analysis), id);
        }

        // "Not found" in both cases: the caller cannot find out which ids exist for other users.
        throw new NotFoundException(ErrorCodes.AnalysisNotFound, "The analysis was not found.");
    }

    /// <summary>Stale writes are refused: the caller must name the version it last saw.</summary>
    public static void EnsureVersion(Analysis analysis, uint? expectedVersion, bool required)
    {
        if (expectedVersion is null)
        {
            if (required)
            {
                throw new RequestValidationException(ErrorCodes.ValidationFailed, "The expected version of the analysis is required.");
            }

            return;
        }

        if (expectedVersion != analysis.Version)
        {
            throw new ConcurrencyConflictException();
        }
    }
}
