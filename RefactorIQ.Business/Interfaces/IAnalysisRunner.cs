namespace RefactorIQ.Business.Interfaces;

/// <summary>
/// Runs CPU-bound analysis work on untrusted input under resource limits:
/// a maximum number of concurrent runs and a time limit.
/// </summary>
public interface IAnalysisRunner
{
    /// <exception cref="RefactorIQ.Common.Errors.AnalysisBusyException">All slots are in use.</exception>
    /// <exception cref="RefactorIQ.Common.Errors.AnalysisTimeoutException">The work exceeded the time limit.</exception>
    Task<T> RunAsync<T>(Func<CancellationToken, T> work, CancellationToken cancellationToken);
}
