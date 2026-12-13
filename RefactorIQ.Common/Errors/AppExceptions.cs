namespace RefactorIQ.Common.Errors;

/// <summary>
/// Base class for every expected, user-facing failure. Carries a stable <see cref="Code"/>;
/// the Web API maps each subclass to an HTTP status in one place.
/// </summary>
public abstract class AppException : Exception
{
    protected AppException(string code, string message) : base(message) => Code = code;

    public string Code { get; }
}

/// <summary>The request is malformed or breaks a business rule (HTTP 400).</summary>
public class RequestValidationException(string code, string message) : AppException(code, message);

/// <summary>The requested programming language has no registered provider (HTTP 400).</summary>
public sealed class UnsupportedLanguageException(string languageId)
    : RequestValidationException(ErrorCodes.LanguageUnsupported, $"The language '{languageId}' is not supported.");

/// <summary>Wrong user name or password (HTTP 401). Deliberately vague.</summary>
public sealed class InvalidCredentialsException()
    : AppException(ErrorCodes.InvalidCredentials, "Invalid user name or password.");

/// <summary>The caller is not signed in or the account is unusable (HTTP 401).</summary>
public sealed class UnauthenticatedException(string code = ErrorCodes.Unauthenticated, string message = "Authentication is required.")
    : AppException(code, message);

/// <summary>The resource does not exist or does not belong to the caller (HTTP 404).</summary>
public sealed class NotFoundException(string code, string message) : AppException(code, message);

/// <summary>The request conflicts with the current state of the resource (HTTP 409).</summary>
public class ConflictException(string code, string message) : AppException(code, message);

/// <summary>The resource was changed by another request since it was read (HTTP 409).</summary>
public sealed class ConcurrencyConflictException()
    : ConflictException(ErrorCodes.ConcurrencyConflict, "The record was changed by another operation. Reload it and try again.");

/// <summary>The submitted source exceeds the configured size limit (HTTP 413).</summary>
public sealed class PayloadTooLargeException(int maxLength)
    : AppException(ErrorCodes.SourceTooLarge, $"The source code is larger than the allowed {maxLength} characters.");

/// <summary>The analysis did not finish within the configured time (HTTP 408).</summary>
public sealed class AnalysisTimeoutException(int seconds)
    : AppException(ErrorCodes.AnalysisTimeout, $"The analysis did not finish within {seconds} seconds.");

/// <summary>The source is nested too deeply or is otherwise too complex to analyse safely (HTTP 422).</summary>
public sealed class SourceTooComplexException()
    : AppException(ErrorCodes.SourceTooComplex, "The source code is too complex to analyse safely.");

/// <summary>All analysis slots are in use; the caller should retry shortly (HTTP 429).</summary>
public sealed class AnalysisBusyException()
    : AppException(ErrorCodes.AnalysisBusy, "The server is busy analysing other requests. Please try again in a moment.");
