using Microsoft.AspNetCore.Diagnostics;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.WebApi.Infrastructure;

/// <summary>
/// The single place where exceptions become HTTP responses, so controllers contain no try/catch.
/// Expected failures (AppException) keep their code and message; anything else is logged and
/// answered with a generic 500 - stack traces and internal details never reach the client.
/// </summary>
public sealed class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        if (exception is OperationCanceledException && httpContext.RequestAborted.IsCancellationRequested)
        {
            return true; // the client went away; there is nobody to answer
        }

        if (exception is AppException expected)
        {
            await ApiProblem.WriteAsync(httpContext, StatusFor(expected), expected.Code, expected.Message);
            return true;
        }

        if (exception is BadHttpRequestException badRequest)
        {
            var tooLarge = badRequest.StatusCode == StatusCodes.Status413PayloadTooLarge;
            await ApiProblem.WriteAsync(
                httpContext,
                badRequest.StatusCode,
                tooLarge ? ErrorCodes.SourceTooLarge : ErrorCodes.ValidationFailed,
                tooLarge ? "The request is too large." : "The request could not be read.");
            return true;
        }

        logger.LogError(exception, "Unhandled exception for {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        var audit = httpContext.RequestServices.GetRequiredService<IAuditLogService>();
        await audit.WriteAsync(AuditAction.ApplicationError, false, $"{httpContext.Request.Method} {httpContext.Request.Path}: {exception.GetType().Name}");

        await ApiProblem.WriteAsync(
            httpContext, StatusCodes.Status500InternalServerError, ErrorCodes.Unexpected, "An unexpected error occurred.");
        return true;
    }

    private static int StatusFor(AppException exception) => exception switch
    {
        RequestValidationException => StatusCodes.Status400BadRequest,
        InvalidCredentialsException or UnauthenticatedException => StatusCodes.Status401Unauthorized,
        NotFoundException => StatusCodes.Status404NotFound,
        AnalysisTimeoutException => StatusCodes.Status408RequestTimeout,
        ConflictException => StatusCodes.Status409Conflict,
        PayloadTooLargeException => StatusCodes.Status413PayloadTooLarge,
        SourceTooComplexException => StatusCodes.Status422UnprocessableEntity,
        AnalysisBusyException => StatusCodes.Status429TooManyRequests,
        _ => StatusCodes.Status500InternalServerError
    };
}
