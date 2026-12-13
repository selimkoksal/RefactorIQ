using RefactorIQ.Common.Dtos;

namespace RefactorIQ.Business.Interfaces;

public interface IDashboardService
{
    /// <summary>Statistics computed from the current user's stored analyses.</summary>
    Task<DashboardDto> GetAsync(CancellationToken cancellationToken);
}
