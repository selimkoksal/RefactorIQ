using System.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace RefactorIQ.WebApi.Infrastructure;

/// <summary>
/// Builds the one error format of the API: RFC 7807 ProblemDetails plus a stable machine-readable
/// "code" (translated by the UI) and the trace id (to find the request in the logs).
/// </summary>
public static class ApiProblem
{
    public const string ContentType = "application/problem+json";

    public static ProblemDetails Create(HttpContext context, int status, string code, string detail) =>
        Enrich(new ProblemDetails { Status = status, Title = TitleFor(status), Detail = detail }, context, code);

    public static T Enrich<T>(T problem, HttpContext context, string code)
        where T : ProblemDetails
    {
        problem.Extensions["code"] = code;
        problem.Extensions["traceId"] = Activity.Current?.Id ?? context.TraceIdentifier;
        return problem;
    }

    public static Task WriteAsync(HttpContext context, int status, string code, string detail)
    {
        context.Response.StatusCode = status;
        return context.Response.WriteAsJsonAsync(Create(context, status, code, detail), options: null, contentType: ContentType);
    }

    private static string TitleFor(int status) => status switch
    {
        StatusCodes.Status400BadRequest => "Bad request",
        StatusCodes.Status401Unauthorized => "Unauthorized",
        StatusCodes.Status403Forbidden => "Forbidden",
        StatusCodes.Status404NotFound => "Not found",
        StatusCodes.Status408RequestTimeout => "Request timeout",
        StatusCodes.Status409Conflict => "Conflict",
        StatusCodes.Status413PayloadTooLarge => "Payload too large",
        StatusCodes.Status422UnprocessableEntity => "Unprocessable content",
        StatusCodes.Status429TooManyRequests => "Too many requests",
        _ => "Server error"
    };
}
