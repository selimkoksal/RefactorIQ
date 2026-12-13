using Microsoft.Extensions.Options;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Errors;
using RefactorIQ.Common.Options;

namespace RefactorIQ.Business.Services;

/// <summary>
/// Protects the server from expensive or hostile input:
///  - at most MaxConcurrentAnalyses run at the same time; further requests are refused at once (429),
///  - a run that exceeds AnalysisTimeoutSeconds is cancelled and reported as a timeout (408).
/// A slot is released only when the work has really ended. Some compiler phases cannot be interrupted,
/// so a timed-out run may finish in the background; it keeps its slot until then and cannot pile up.
/// Singleton: the slots are shared by all requests.
/// </summary>
public sealed class AnalysisRunner(IOptions<AnalysisOptions> options) : IAnalysisRunner, IDisposable
{
    private static readonly TimeSpan GracePeriod = TimeSpan.FromSeconds(2);

    private readonly SemaphoreSlim _slots = new(options.Value.MaxConcurrentAnalyses);
    private readonly int _timeoutSeconds = options.Value.AnalysisTimeoutSeconds;

    public async Task<T> RunAsync<T>(Func<CancellationToken, T> work, CancellationToken cancellationToken)
    {
        if (!await _slots.WaitAsync(TimeSpan.Zero, cancellationToken))
        {
            throw new AnalysisBusyException();
        }

        // Cancelled by the caller (request aborted) or by the time limit, whichever comes first.
        var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(TimeSpan.FromSeconds(_timeoutSeconds));

        var run = Task.Run(() =>
        {
            try
            {
                return work(limit.Token);
            }
            finally
            {
                limit.Dispose();
                _slots.Release();
            }
        });

        try
        {
            // The extra wait bounds the response time even if the work ignores the cancellation.
            return await run.WaitAsync(TimeSpan.FromSeconds(_timeoutSeconds) + GracePeriod, CancellationToken.None);
        }
        catch (Exception exception) when (exception is TimeoutException or OperationCanceledException)
        {
            if (cancellationToken.IsCancellationRequested)
            {
                throw new OperationCanceledException(cancellationToken);
            }

            throw new AnalysisTimeoutException(_timeoutSeconds);
        }
    }

    public void Dispose() => _slots.Dispose();
}
