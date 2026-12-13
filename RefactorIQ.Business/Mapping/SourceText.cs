using System.Security.Cryptography;
using System.Text;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.Business.Mapping;

/// <summary>Small, pure helpers for submitted source code and its file name.</summary>
public static class SourceText
{
    private const int MaxFileNameLength = 200;

    /// <summary>SHA-256 as lower-case hex. Identifies a text without storing or comparing the text itself.</summary>
    public static string Hash(string text) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)));

    public static int CountLines(string text) =>
        text.Length == 0 ? 0 : text.Count(character => character == '\n') + 1;

    /// <summary>
    /// Returns a safe display name for an uploaded file: no directory part, no unusual characters,
    /// and an extension the language accepts. The name is only stored and shown - it is never used as a path.
    /// </summary>
    public static string NormalizeFileName(string? fileName, LanguageDescriptor language)
    {
        var defaultExtension = language.FileExtensions[0];
        if (string.IsNullOrWhiteSpace(fileName))
        {
            return "Untitled" + defaultExtension;
        }

        // Keep only the part after the last path separator (blocks "..\..\x" style names).
        var name = fileName.Trim();
        name = name[(name.LastIndexOfAny(['/', '\\']) + 1)..];

        var hasAllowedExtension = language.FileExtensions.Any(extension =>
            name.Length > extension.Length && name.EndsWith(extension, StringComparison.OrdinalIgnoreCase));
        if (!hasAllowedExtension || name.Length > MaxFileNameLength)
        {
            throw new RequestValidationException(
                ErrorCodes.InvalidFileName,
                $"Only {string.Join(", ", language.FileExtensions)} files with a name of at most {MaxFileNameLength} characters are accepted.");
        }

        return new string(name.Select(character => IsSafe(character) ? character : '_').ToArray());
    }

    private static bool IsSafe(char character) =>
        char.IsLetterOrDigit(character) || character is '.' or '-' or '_' or ' ' or '(' or ')';
}
