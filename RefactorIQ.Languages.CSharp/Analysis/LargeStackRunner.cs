using System.Runtime.ExceptionServices;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// Runs Roslyn work on a dedicated thread with a large stack.
/// Why: Roslyn's parser is recursive. Most of its recursion is protected by a stack guard, but a few
/// look-ahead paths are not (deeply nested parentheses, generics, tuples, patterns, interpolated strings).
/// On a normal 1 MB stack such input ends in a StackOverflowException, which cannot be caught and
/// terminates the whole process. Recursion depth is bounded by the length of the source, and the source
/// length is limited, so a stack sized for that limit turns the crash into an ordinary, controlled result.
/// The memory is only reserved; pages are committed when they are actually used.
/// </summary>
internal static class LargeStackRunner
{
    // Measured with the worst input shapes at the maximum source length (see docs/ARCHITECTURE.md).
    private const int StackSizeBytes = 256 * 1024 * 1024;

    public static T Run<T>(Func<T> work)
    {
        T result = default!;
        ExceptionDispatchInfo? failure = null;

        var thread = new Thread(
            () =>
            {
                try
                {
                    result = work();
                }
                catch (InsufficientExecutionStackException)
                {
                    // Roslyn's own stack guard fired: report it as a controlled application error.
                    failure = ExceptionDispatchInfo.Capture(new SourceTooComplexException());
                }
                catch (Exception exception)
                {
                    failure = ExceptionDispatchInfo.Capture(exception);
                }
            },
            StackSizeBytes)
        {
            IsBackground = true,
            Name = "RefactorIQ.Roslyn"
        };

        thread.Start();
        thread.Join();

        // Rethrow on the caller's thread with the original stack trace.
        failure?.Throw();
        return result;
    }
}
