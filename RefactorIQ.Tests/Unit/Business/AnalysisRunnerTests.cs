using Microsoft.Extensions.Options;
using RefactorIQ.Business.Services;
using RefactorIQ.Common.Errors;
using RefactorIQ.Common.Options;

namespace RefactorIQ.Tests.Unit.Business;

/// <summary>Resource limits for work on untrusted input: concurrency slots and the time limit.</summary>
[Trait("Category", "Unit")]
public class AnalysisRunnerTests
{
    private static AnalysisRunner CreateRunner(int slots, int timeoutSeconds = 30) =>
        new(Options.Create(new AnalysisOptions { MaxConcurrentAnalyses = slots, AnalysisTimeoutSeconds = timeoutSeconds }));

    [Fact]
    public async Task Returns_the_result_and_passes_exceptions_through()
    {
        using var runner = CreateRunner(slots: 1);

        Assert.Equal(42, await runner.RunAsync(_ => 42, CancellationToken.None));
        await Assert.ThrowsAsync<SourceTooComplexException>(
            () => runner.RunAsync<int>(_ => throw new SourceTooComplexException(), CancellationToken.None));
        Assert.Equal(7, await RetryWhileBusyAsync(() => runner.RunAsync(_ => 7, CancellationToken.None))); // the failed run gave its slot back
    }

    [Fact]
    public async Task Refuses_immediately_when_every_slot_is_busy()
    {
        using var runner = CreateRunner(slots: 2);
        using var release = new ManualResetEventSlim();
        var first = runner.RunAsync(_ => { release.Wait(); return 1; }, CancellationToken.None);
        var second = runner.RunAsync(_ => { release.Wait(); return 2; }, CancellationToken.None);

        var exception = await Assert.ThrowsAsync<AnalysisBusyException>(() => runner.RunAsync(_ => 3, CancellationToken.None));
        release.Set();

        Assert.Equal(ErrorCodes.AnalysisBusy, exception.Code);
        var results = await Task.WhenAll(first, second);
        Assert.Equal([1, 2], results);
        Assert.Equal(3, await RetryWhileBusyAsync(() => runner.RunAsync(_ => 3, CancellationToken.None))); // slots are free again
    }

    [Fact]
    public async Task Work_that_honours_cancellation_is_stopped_at_the_time_limit()
    {
        using var runner = CreateRunner(slots: 1, timeoutSeconds: 1);

        var exception = await Assert.ThrowsAsync<AnalysisTimeoutException>(() => runner.RunAsync(
            token =>
            {
                token.WaitHandle.WaitOne();
                token.ThrowIfCancellationRequested();
                return 0;
            },
            CancellationToken.None));

        Assert.Equal(ErrorCodes.AnalysisTimeout, exception.Code);
    }

    [Fact]
    public async Task Work_that_ignores_cancellation_times_out_but_keeps_its_slot_until_it_really_ends()
    {
        using var runner = CreateRunner(slots: 1, timeoutSeconds: 1);
        using var release = new ManualResetEventSlim();

        // Like the compiler phases that cannot be interrupted: the caller gets an answer, the work goes on.
        await Assert.ThrowsAsync<AnalysisTimeoutException>(
            () => runner.RunAsync(_ => { release.Wait(); return 0; }, CancellationToken.None));
        await Assert.ThrowsAsync<AnalysisBusyException>(() => runner.RunAsync(_ => 1, CancellationToken.None));

        release.Set();
        Assert.Equal(1, await RetryWhileBusyAsync(() => runner.RunAsync(_ => 1, CancellationToken.None)));
    }

    [Fact]
    public async Task A_request_aborted_by_the_caller_is_reported_as_cancelled_not_as_a_timeout()
    {
        using var runner = CreateRunner(slots: 1);
        using var caller = new CancellationTokenSource();

        var run = runner.RunAsync(
            token =>
            {
                token.WaitHandle.WaitOne();
                token.ThrowIfCancellationRequested();
                return 0;
            },
            caller.Token);
        await caller.CancelAsync();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => run);
    }

    /// <summary>The slot is released by the worker just after the result is handed over, so allow it a moment.</summary>
    private static async Task<int> RetryWhileBusyAsync(Func<Task<int>> action)
    {
        for (var attempt = 0; ; attempt++)
        {
            try
            {
                return await action();
            }
            catch (AnalysisBusyException) when (attempt < 100)
            {
                await Task.Delay(20);
            }
        }
    }
}
